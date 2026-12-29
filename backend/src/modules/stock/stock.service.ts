import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, StockMovementType } from '@prisma/client';
import { TenantContextService } from '../../common/tenant/tenant-context.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import {
  StockAdjustmentDto,
  StockMovementsQueryDto,
  StockPurchaseDto,
} from './dto/stock.dto.js';

@Injectable()
export class StockService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantContext: TenantContextService,
  ) {}

  async listWarehouses() {
    const businessId = this.tenantContext.getBusinessId();
    return this.prisma.warehouse.findMany({
      where: { businessId, isActive: true },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
  }

  async getLowStockAlerts() {
    const businessId = this.tenantContext.getBusinessId();
    const products = await this.prisma.product.findMany({
      where: { businessId, isActive: true },
      include: {
        category: { select: { id: true, name: true } },
        stockBalances: true,
      },
      orderBy: { name: 'asc' },
    });

    return products
      .map((product) => {
        const currentStock = product.stockBalances.reduce(
          (sum, b) => sum + b.quantity,
          0,
        );
        return {
          id: product.id,
          sku: product.sku,
          barcode: product.barcode,
          name: product.name,
          brand: product.brand,
          category: product.category,
          currentStock,
          minStock: product.minStock,
          deficit: Math.max(0, product.minStock - currentStock),
        };
      })
      .filter((item) => item.currentStock <= item.minStock)
      .sort((a, b) => a.currentStock - b.currentStock);
  }

  async getMovements(query: StockMovementsQueryDto) {
    const businessId = this.tenantContext.getBusinessId();
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const skip = (page - 1) * limit;

    const where: Prisma.StockMovementWhereInput = {
      product: { businessId },
      productId: query.productId || undefined,
      type: query.type || undefined,
    };

    const [data, total] = await Promise.all([
      this.prisma.stockMovement.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          product: { select: { id: true, sku: true, name: true } },
          warehouse: { select: { id: true, code: true, name: true } },
          user: { select: { id: true, fullName: true, username: true } },
        },
      }),
      this.prisma.stockMovement.count({ where }),
    ]);

    return {
      data,
      meta: { page, limit, total },
    };
  }

  async recordPurchase(dto: StockPurchaseDto, userId: string) {
    const movement = await this.prisma.$transaction(async (tx) => {
      const warehouseId = await this.resolveWarehouseId(tx, dto.warehouseId);
      const result = await this.applyMovementInTx(tx, {
        productId: dto.productId,
        warehouseId,
        type: StockMovementType.PURCHASE_IN,
        quantityDelta: dto.quantity,
        unitCost: dto.unitCost,
        reason: dto.reason?.trim() || 'Ingreso por compra',
        userId,
        allowNegativeStock: true,
      });

      if (dto.updateProductCost && dto.unitCost !== undefined) {
        const product = await tx.product.findUnique({
          where: { id: dto.productId },
        });
        if (product) {
          await tx.product.update({
            where: { id: dto.productId },
            data: { costPrice: dto.unitCost },
          });
          await tx.productPriceHistory.create({
            data: {
              productId: dto.productId,
              oldCostPrice: product.costPrice,
              newCostPrice: dto.unitCost,
              oldSalePrice: product.salePrice,
              newSalePrice: product.salePrice,
              reason: dto.reason?.trim() || 'Actualización de costo por compra',
              userId,
            },
          });
        }
      }

      return result;
    });

    await this.auditService.log({
      userId,
      action: 'STOCK_PURCHASE',
      entity: 'StockMovement',
      entityId: movement.id,
      newData: movement,
    });

    return movement;
  }

  async recordAdjustment(dto: StockAdjustmentDto, userId: string) {
    const quantityDelta =
      dto.type === StockMovementType.ADJUSTMENT_IN
        ? dto.quantity
        : -dto.quantity;

    const businessId = this.tenantContext.getBusinessId();
    const movement = await this.prisma.$transaction(async (tx) => {
      const warehouseId = await this.resolveWarehouseId(tx, dto.warehouseId);
      const fiscalConfig = await tx.fiscalConfig.findFirst({
        where: { businessId, isActive: true },
        select: { allowNegativeStock: true },
      });

      return this.applyMovementInTx(tx, {
        productId: dto.productId,
        warehouseId,
        type: dto.type,
        quantityDelta,
        reason: dto.reason.trim(),
        userId,
        allowNegativeStock: fiscalConfig?.allowNegativeStock ?? false,
      });
    });

    await this.auditService.log({
      userId,
      action: 'STOCK_ADJUSTMENT',
      entity: 'StockMovement',
      entityId: movement.id,
      newData: movement,
    });

    return movement;
  }

  /**
   * Método reutilizable dentro de transacciones Prisma (ej. Ventas POS, Remitos, NC).
   */
  async applyMovementInTx(
    tx: Prisma.TransactionClient,
    params: {
      productId: string;
      warehouseId: string;
      type: StockMovementType;
      quantityDelta: number;
      unitCost?: number;
      documentId?: string;
      reason?: string;
      userId: string;
      allowNegativeStock: boolean;
    },
  ) {
    const product = await tx.product.findUnique({
      where: { id: params.productId },
      select: { id: true, name: true, sku: true },
    });

    if (!product) {
      throw new NotFoundException('Producto no encontrado.');
    }

    const currentBalance = await tx.stockBalance.findUnique({
      where: {
        productId_warehouseId: {
          productId: params.productId,
          warehouseId: params.warehouseId,
        },
      },
    });

    const nextQuantity = (currentBalance?.quantity ?? 0) + params.quantityDelta;
    if (!params.allowNegativeStock && nextQuantity < 0) {
      throw new BadRequestException(
        `Stock insuficiente para "${product.name}" (SKU ${product.sku}). Disponible: ${currentBalance?.quantity ?? 0}.`,
      );
    }

    await tx.stockBalance.upsert({
      where: {
        productId_warehouseId: {
          productId: params.productId,
          warehouseId: params.warehouseId,
        },
      },
      update: { quantity: nextQuantity },
      create: {
        productId: params.productId,
        warehouseId: params.warehouseId,
        quantity: nextQuantity,
      },
    });

    return tx.stockMovement.create({
      data: {
        productId: params.productId,
        warehouseId: params.warehouseId,
        type: params.type,
        quantityDelta: params.quantityDelta,
        balanceAfter: nextQuantity,
        unitCost: params.unitCost,
        documentId: params.documentId,
        reason: params.reason,
        userId: params.userId,
      },
      include: {
        product: { select: { id: true, sku: true, name: true } },
        warehouse: { select: { id: true, code: true, name: true } },
      },
    });
  }

  private async resolveWarehouseId(
    tx: Prisma.TransactionClient,
    warehouseId?: string,
  ): Promise<string> {
    const businessId = this.tenantContext.getBusinessId();

    if (warehouseId) {
      const exists = await tx.warehouse.findFirst({
        where: { id: warehouseId, businessId },
        select: { id: true },
      });
      if (!exists) {
        throw new NotFoundException('Depósito no encontrado.');
      }
      return exists.id;
    }

    const defaultWarehouse = await tx.warehouse.findFirst({
      where: { businessId, isDefault: true, isActive: true },
      select: { id: true },
    });

    if (!defaultWarehouse) {
      const created = await tx.warehouse.create({
        data: {
          businessId,
          code: 'MAIN',
          name: 'Depósito Principal',
          isDefault: true,
        },
      });
      return created.id;
    }

    return defaultWarehouse.id;
  }
}

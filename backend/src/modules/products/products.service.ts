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
  CreateProductDto,
  LinkProductEquivalentDto,
  LinkProductSupplierDto,
  ProductQueryDto,
  UpdateProductDto,
  UpdateProductPriceDto,
} from './dto/product.dto.js';

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantContext: TenantContextService,
  ) {}

  async findAll(query: ProductQueryDto) {
    const businessId = this.tenantContext.getBusinessId();
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const skip = (page - 1) * limit;

    const tokens = query.q
      ? query.q
          .trim()
          .split(/\s+/)
          .filter(Boolean)
      : [];

    const where: Prisma.ProductWhereInput = {
      businessId,
      isActive: query.onlyActive !== false ? true : undefined,
      categoryId: query.categoryId || undefined,
      suppliers: query.supplierId
        ? { some: { supplierId: query.supplierId } }
        : undefined,
      AND:
        tokens.length > 0
          ? tokens.map((token) => ({
              OR: [
                { barcode: { contains: token, mode: 'insensitive' } },
                { sku: { contains: token, mode: 'insensitive' } },
                { name: { contains: token, mode: 'insensitive' } },
                { brand: { contains: token, mode: 'insensitive' } },
                { description: { contains: token, mode: 'insensitive' } },
                {
                  category: {
                    name: { contains: token, mode: 'insensitive' },
                  },
                },
              ],
            }))
          : undefined,
    };

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy: { name: 'asc' },
        include: {
          category: { select: { id: true, name: true } },
          stockBalances: {
            include: {
              warehouse: { select: { id: true, code: true, name: true } },
            },
          },
          suppliers: {
            include: {
              supplier: { select: { id: true, name: true } },
            },
          },
          _count: {
            select: { equivalentsFrom: true, equivalentsTo: true },
          },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    const mapped = items.map((product) => {
      const currentStock = product.stockBalances.reduce(
        (sum, b) => sum + b.quantity,
        0,
      );
      return {
        ...product,
        currentStock,
        isLowStock: currentStock <= product.minStock,
      };
    });

    const filtered = query.lowStock
      ? mapped.filter((item) => item.isLowStock)
      : mapped;

    return {
      data: filtered,
      meta: {
        page,
        limit,
        total: query.lowStock ? filtered.length : total,
      },
    };
  }

  async findByCode(code: string) {
    const businessId = this.tenantContext.getBusinessId();
    const trimmed = code.trim();
    const product = await this.prisma.product.findFirst({
      where: {
        businessId,
        isActive: true,
        OR: [
          { barcode: trimmed },
          { sku: { equals: trimmed, mode: 'insensitive' } },
        ],
      },
      include: {
        category: { select: { id: true, name: true } },
        stockBalances: {
          include: {
            warehouse: { select: { id: true, code: true, name: true } },
          },
        },
      },
    });

    if (!product) {
      throw new NotFoundException(
        `No se encontró ningún producto activo con el código "${trimmed}".`,
      );
    }

    const currentStock = product.stockBalances.reduce(
      (sum, b) => sum + b.quantity,
      0,
    );

    return {
      ...product,
      currentStock,
      isLowStock: currentStock <= product.minStock,
    };
  }

  async findOne(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        stockBalances: {
          include: { warehouse: true },
        },
        suppliers: {
          include: { supplier: true },
          orderBy: [{ isPrimary: 'desc' }, { updatedAt: 'desc' }],
        },
        equivalentsFrom: {
          include: {
            equivalentProduct: {
              select: {
                id: true,
                sku: true,
                barcode: true,
                name: true,
                brand: true,
                salePrice: true,
                stockBalances: true,
              },
            },
          },
        },
        equivalentsTo: {
          include: {
            product: {
              select: {
                id: true,
                sku: true,
                barcode: true,
                name: true,
                brand: true,
                salePrice: true,
                stockBalances: true,
              },
            },
          },
        },
        priceHistory: {
          take: 15,
          orderBy: { createdAt: 'desc' },
          include: {
            user: { select: { id: true, fullName: true, username: true } },
          },
        },
      },
    });

    if (!product) {
      throw new NotFoundException('Producto no encontrado.');
    }

    const currentStock = product.stockBalances.reduce(
      (sum, b) => sum + b.quantity,
      0,
    );

    // Unifica equivalencias bidireccionales sin duplicados
    const equivalentsMap = new Map<
      string,
      {
        id: string;
        sku: string;
        barcode: string | null;
        name: string;
        brand: string | null;
        salePrice: Prisma.Decimal;
        currentStock: number;
        notes: string | null;
      }
    >();

    for (const rel of product.equivalentsFrom) {
      const p = rel.equivalentProduct;
      equivalentsMap.set(p.id, {
        id: p.id,
        sku: p.sku,
        barcode: p.barcode,
        name: p.name,
        brand: p.brand,
        salePrice: p.salePrice,
        currentStock: p.stockBalances.reduce((s, b) => s + b.quantity, 0),
        notes: rel.notes,
      });
    }
    for (const rel of product.equivalentsTo) {
      const p = rel.product;
      if (!equivalentsMap.has(p.id)) {
        equivalentsMap.set(p.id, {
          id: p.id,
          sku: p.sku,
          barcode: p.barcode,
          name: p.name,
          brand: p.brand,
          salePrice: p.salePrice,
          currentStock: p.stockBalances.reduce((s, b) => s + b.quantity, 0),
          notes: rel.notes,
        });
      }
    }

    return {
      ...product,
      currentStock,
      isLowStock: currentStock <= product.minStock,
      equivalents: Array.from(equivalentsMap.values()),
    };
  }

  private async generateNextSku(
    businessId: string,
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<string> {
    const existing = await db.product.findMany({
      where: { businessId },
      select: { sku: true },
    });

    const existingSet = new Set(existing.map((p) => p.sku.toUpperCase()));
    let maxNum = 0;

    for (const item of existing) {
      const match = item.sku.trim().match(/(\d+)$/);
      if (match) {
        const parsed = Number.parseInt(match[1], 10);
        if (Number.isFinite(parsed) && parsed > maxNum) {
          maxNum = parsed;
        }
      }
    }

    let next = maxNum + 1;
    let candidate = String(next).padStart(4, '0');
    while (existingSet.has(candidate)) {
      next += 1;
      candidate = String(next).padStart(4, '0');
    }

    return candidate;
  }

  async getNextSku() {
    const businessId = this.tenantContext.getBusinessId();
    const nextSku = await this.generateNextSku(businessId);
    return { nextSku };
  }

  async create(dto: CreateProductDto, userId: string) {
    const businessId = this.tenantContext.getBusinessId();
    const marginPercent =
      dto.marginPercent ??
      (dto.costPrice > 0
        ? Number((((dto.salePrice - dto.costPrice) / dto.costPrice) * 100).toFixed(2))
        : 0);

    const created = await this.prisma.$transaction(async (tx) => {
      const defaultWarehouse = await tx.warehouse.findFirst({
        where: { businessId, isDefault: true, isActive: true },
      });

      const resolvedSku = dto.sku?.trim()
        ? dto.sku.trim().toUpperCase()
        : await this.generateNextSku(businessId, tx);

      const product = await tx.product.create({
        data: {
          businessId,
          sku: resolvedSku,
          barcode: dto.barcode?.trim() || null,
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          brand: dto.brand?.trim() || null,
          categoryId: dto.categoryId || null,
          costPrice: dto.costPrice,
          marginPercent,
          salePrice: dto.salePrice,
          ivaRate: dto.ivaRate ?? 21,
          minStock: dto.minStock ?? 0,
        },
      });

      if (defaultWarehouse) {
        const initialStock = dto.initialStock ?? 0;
        await tx.stockBalance.create({
          data: {
            productId: product.id,
            warehouseId: defaultWarehouse.id,
            quantity: initialStock,
          },
        });

        if (initialStock > 0) {
          await tx.stockMovement.create({
            data: {
              productId: product.id,
              warehouseId: defaultWarehouse.id,
              type: StockMovementType.ADJUSTMENT_IN,
              quantityDelta: initialStock,
              balanceAfter: initialStock,
              unitCost: dto.costPrice,
              reason: 'Stock inicial al dar de alta el producto',
              userId,
            },
          });
        }
      }

      if (dto.supplierId) {
        await tx.productSupplier.create({
          data: {
            productId: product.id,
            supplierId: dto.supplierId,
            supplierSku: dto.supplierSku?.trim() || null,
            costPrice: dto.costPrice,
            isPrimary: true,
          },
        });
      }

      return product;
    });

    await this.auditService.log({
      userId,
      action: 'PRODUCT_CREATE',
      entity: 'Product',
      entityId: created.id,
      newData: created,
    });

    return this.findOne(created.id);
  }

  async update(id: string, dto: UpdateProductDto, userId: string) {
    const existing = await this.prisma.product.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Producto no encontrado.');
    }

    const updated = await this.prisma.product.update({
      where: { id },
      data: {
        sku: dto.sku ? dto.sku.trim().toUpperCase() : undefined,
        barcode:
          dto.barcode !== undefined ? dto.barcode.trim() || null : undefined,
        name: dto.name?.trim(),
        description:
          dto.description !== undefined
            ? dto.description.trim() || null
            : undefined,
        brand: dto.brand !== undefined ? dto.brand.trim() || null : undefined,
        categoryId: dto.categoryId !== undefined ? dto.categoryId : undefined,
        ivaRate: dto.ivaRate,
        minStock: dto.minStock,
        isActive: dto.isActive,
      },
    });

    await this.auditService.log({
      userId,
      action: 'PRODUCT_UPDATE',
      entity: 'Product',
      entityId: id,
      oldData: existing,
      newData: updated,
    });

    return this.findOne(id);
  }

  async updatePrice(id: string, dto: UpdateProductPriceDto, userId: string) {
    const existing = await this.prisma.product.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Producto no encontrado.');
    }

    const marginPercent =
      dto.marginPercent ??
      (dto.costPrice > 0
        ? Number((((dto.salePrice - dto.costPrice) / dto.costPrice) * 100).toFixed(2))
        : 0);

    const updated = await this.prisma.$transaction(async (tx) => {
      const product = await tx.product.update({
        where: { id },
        data: {
          costPrice: dto.costPrice,
          marginPercent,
          salePrice: dto.salePrice,
        },
      });

      await tx.productPriceHistory.create({
        data: {
          productId: id,
          oldCostPrice: existing.costPrice,
          newCostPrice: dto.costPrice,
          oldSalePrice: existing.salePrice,
          newSalePrice: dto.salePrice,
          reason: dto.reason?.trim() || 'Actualización manual de precio',
          userId,
        },
      });

      return product;
    });

    await this.auditService.log({
      userId,
      action: 'PRODUCT_PRICE_UPDATE',
      entity: 'Product',
      entityId: id,
      oldData: {
        costPrice: existing.costPrice,
        salePrice: existing.salePrice,
      },
      newData: {
        costPrice: updated.costPrice,
        salePrice: updated.salePrice,
        reason: dto.reason,
      },
    });

    return updated;
  }

  async getPriceHistory(id: string) {
    const exists = await this.prisma.product.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) {
      throw new NotFoundException('Producto no encontrado.');
    }

    return this.prisma.productPriceHistory.findMany({
      where: { productId: id },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, fullName: true, username: true } },
      },
    });
  }

  async linkSupplier(
    productId: string,
    dto: LinkProductSupplierDto,
    userId: string,
  ) {
    await this.ensureProductExists(productId);

    const relation = await this.prisma.$transaction(async (tx) => {
      if (dto.isPrimary) {
        await tx.productSupplier.updateMany({
          where: { productId, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      return tx.productSupplier.upsert({
        where: {
          productId_supplierId: { productId, supplierId: dto.supplierId },
        },
        update: {
          supplierSku: dto.supplierSku?.trim() || null,
          costPrice: dto.costPrice,
          isPrimary: dto.isPrimary ?? false,
          lastCostUpdatedAt: new Date(),
        },
        create: {
          productId,
          supplierId: dto.supplierId,
          supplierSku: dto.supplierSku?.trim() || null,
          costPrice: dto.costPrice,
          isPrimary: dto.isPrimary ?? false,
        },
        include: { supplier: true },
      });
    });

    await this.auditService.log({
      userId,
      action: 'PRODUCT_SUPPLIER_LINK',
      entity: 'Product',
      entityId: productId,
      newData: relation,
    });

    return relation;
  }

  async unlinkSupplier(productId: string, supplierId: string, userId: string) {
    await this.prisma.productSupplier.delete({
      where: { productId_supplierId: { productId, supplierId } },
    });

    await this.auditService.log({
      userId,
      action: 'PRODUCT_SUPPLIER_UNLINK',
      entity: 'Product',
      entityId: productId,
      oldData: { supplierId },
    });

    return { success: true };
  }

  async linkEquivalent(
    productId: string,
    dto: LinkProductEquivalentDto,
    userId: string,
  ) {
    if (productId === dto.equivalentProductId) {
      throw new BadRequestException(
        'Un producto no puede ser equivalente de sí mismo.',
      );
    }

    await Promise.all([
      this.ensureProductExists(productId),
      this.ensureProductExists(dto.equivalentProductId),
    ]);

    const relation = await this.prisma.productEquivalence.upsert({
      where: {
        productId_equivalentProductId: {
          productId,
          equivalentProductId: dto.equivalentProductId,
        },
      },
      update: { notes: dto.notes?.trim() || null },
      create: {
        productId,
        equivalentProductId: dto.equivalentProductId,
        notes: dto.notes?.trim() || null,
      },
      include: {
        equivalentProduct: {
          select: { id: true, sku: true, name: true, salePrice: true },
        },
      },
    });

    await this.auditService.log({
      userId,
      action: 'PRODUCT_EQUIVALENT_LINK',
      entity: 'Product',
      entityId: productId,
      newData: relation,
    });

    return relation;
  }

  async unlinkEquivalent(
    productId: string,
    equivalentProductId: string,
    userId: string,
  ) {
    await this.prisma.productEquivalence.deleteMany({
      where: {
        OR: [
          { productId, equivalentProductId },
          { productId: equivalentProductId, equivalentProductId: productId },
        ],
      },
    });

    await this.auditService.log({
      userId,
      action: 'PRODUCT_EQUIVALENT_UNLINK',
      entity: 'Product',
      entityId: productId,
      oldData: { equivalentProductId },
    });

    return { success: true };
  }

  listCategories() {
    const businessId = this.tenantContext.getBusinessId();
    return this.prisma.category.findMany({
      where: { businessId, isActive: true },
      orderBy: { name: 'asc' },
    });
  }

  async createCategory(name: string) {
    const businessId = this.tenantContext.getBusinessId();
    return this.prisma.category.create({
      data: { businessId, name: name.trim() },
    });
  }

  private async ensureProductExists(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!product) {
      throw new NotFoundException('Producto no encontrado.');
    }
  }
}

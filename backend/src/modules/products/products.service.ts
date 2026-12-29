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
  BulkPriceUpdateDto,
  CreateProductDto,
  ImportProductsDto,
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

  async importProducts(dto: ImportProductsDto, userId: string) {
    const businessId = this.tenantContext.getBusinessId();
    const mode = dto.mode ?? 'CREATE_AND_UPDATE';

    const [defaultWarehouse, existingProducts, existingCategories, existingSuppliers] =
      await Promise.all([
        this.prisma.warehouse.findFirst({
          where: { businessId, isDefault: true, isActive: true },
        }),
        this.prisma.product.findMany({
          where: { businessId },
          select: {
            id: true,
            sku: true,
            barcode: true,
            costPrice: true,
            marginPercent: true,
            salePrice: true,
          },
        }),
        this.prisma.category.findMany({
          where: { businessId },
          select: { id: true, name: true },
        }),
        this.prisma.supplier.findMany({
          where: { businessId },
          select: { id: true, name: true },
        }),
      ]);

    const bySku = new Map(existingProducts.map((p) => [p.sku.toUpperCase(), p]));
    const byBarcode = new Map(
      existingProducts
        .filter((p) => p.barcode)
        .map((p) => [p.barcode!.trim(), p]),
    );
    const categoryByName = new Map(
      existingCategories.map((c) => [c.name.trim().toLowerCase(), c.id]),
    );
    const supplierByName = new Map(
      existingSuppliers.map((s) => [s.name.trim().toLowerCase(), s.id]),
    );

    let maxSkuNum = 0;
    for (const p of existingProducts) {
      const m = p.sku.trim().match(/(\d+)$/);
      if (m) {
        const parsed = Number.parseInt(m[1], 10);
        if (Number.isFinite(parsed) && parsed > maxSkuNum) {
          maxSkuNum = parsed;
        }
      }
    }

    const allocateNextSku = (): string => {
      let next = maxSkuNum + 1;
      let candidate = String(next).padStart(4, '0');
      while (bySku.has(candidate)) {
        next += 1;
        candidate = String(next).padStart(4, '0');
      }
      maxSkuNum = next;
      return candidate;
    };

    const ensureCategoryId = async (rawName?: string): Promise<string | null> => {
      const clean = rawName?.trim();
      if (!clean) return null;
      const key = clean.toLowerCase();
      const cached = categoryByName.get(key);
      if (cached) return cached;
      const created = await this.prisma.category.create({
        data: { businessId, name: clean, isActive: true },
        select: { id: true },
      });
      categoryByName.set(key, created.id);
      return created.id;
    };

    const ensureSupplierId = async (rawName?: string): Promise<string | null> => {
      const clean = rawName?.trim();
      if (!clean) return null;
      const key = clean.toLowerCase();
      const cached = supplierByName.get(key);
      if (cached) return cached;
      const created = await this.prisma.supplier.create({
        data: { businessId, name: clean, isActive: true },
        select: { id: true },
      });
      supplierByName.set(key, created.id);
      return created.id;
    };

    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const errors: Array<{
      row: number;
      sku?: string;
      name?: string;
      message: string;
    }> = [];

    for (let index = 0; index < dto.items.length; index++) {
      const rowNum = index + 2; // Fila 1 = encabezados en Excel
      const item = dto.items[index];
      const cleanName = item.name?.trim();
      const cleanSku = item.sku?.trim().toUpperCase() || '';
      const cleanBarcode = item.barcode?.trim() || '';

      try {
        if (!cleanName) {
          throw new Error('Falta el nombre/descripción del producto.');
        }

        const matched =
          (cleanSku ? bySku.get(cleanSku) : undefined) ??
          (cleanBarcode ? byBarcode.get(cleanBarcode) : undefined);

        const costPrice = item.costPrice ?? (matched ? Number(matched.costPrice) : 0);
        let salePrice = item.salePrice;
        let marginPercent = item.marginPercent;

        if (salePrice === undefined && costPrice >= 0 && marginPercent !== undefined) {
          salePrice = Number((costPrice * (1 + marginPercent / 100)).toFixed(2));
        }
        if (salePrice === undefined) {
          if (matched) {
            salePrice = Number(matched.salePrice);
          } else {
            throw new Error(
              'Falta el precio de venta (o costo + margen) para crear el producto.',
            );
          }
        }
        if (marginPercent === undefined) {
          marginPercent =
            costPrice > 0
              ? Number((((salePrice - costPrice) / costPrice) * 100).toFixed(2))
              : 0;
        }

        const categoryId = await ensureCategoryId(item.categoryName);
        const supplierId = await ensureSupplierId(item.supplierName);

        if (matched) {
          if (mode === 'CREATE_ONLY') {
            skippedCount += 1;
            continue;
          }

          await this.prisma.$transaction(async (tx) => {
            await tx.product.update({
              where: { id: matched.id },
              data: {
                ...(mode === 'CREATE_AND_UPDATE'
                  ? {
                      name: cleanName,
                      brand: item.brand?.trim() || undefined,
                      barcode: cleanBarcode || undefined,
                      categoryId: categoryId ?? undefined,
                      ivaRate: item.ivaRate ?? undefined,
                      minStock: item.minStock ?? undefined,
                    }
                  : {}),
                costPrice,
                marginPercent,
                salePrice,
              },
            });

            if (
              Math.abs(costPrice - Number(matched.costPrice)) > 0.0001 ||
              Math.abs(salePrice - Number(matched.salePrice)) > 0.001
            ) {
              await tx.productPriceHistory.create({
                data: {
                  productId: matched.id,
                  oldCostPrice: matched.costPrice,
                  newCostPrice: costPrice,
                  oldSalePrice: matched.salePrice,
                  newSalePrice: salePrice,
                  reason: 'Importación desde Excel',
                  userId,
                },
              });
            }

            if (
              mode === 'CREATE_AND_UPDATE' &&
              item.stock !== undefined &&
              defaultWarehouse
            ) {
              const balance = await tx.stockBalance.findUnique({
                where: {
                  productId_warehouseId: {
                    productId: matched.id,
                    warehouseId: defaultWarehouse.id,
                  },
                },
              });
              const prevQty = balance?.quantity ?? 0;
              const delta = item.stock - prevQty;
              if (delta !== 0) {
                await tx.stockBalance.upsert({
                  where: {
                    productId_warehouseId: {
                      productId: matched.id,
                      warehouseId: defaultWarehouse.id,
                    },
                  },
                  update: { quantity: item.stock },
                  create: {
                    productId: matched.id,
                    warehouseId: defaultWarehouse.id,
                    quantity: item.stock,
                  },
                });
                await tx.stockMovement.create({
                  data: {
                    productId: matched.id,
                    warehouseId: defaultWarehouse.id,
                    type:
                      delta > 0
                        ? StockMovementType.ADJUSTMENT_IN
                        : StockMovementType.ADJUSTMENT_OUT,
                    quantityDelta: delta,
                    balanceAfter: item.stock,
                    unitCost: costPrice,
                    reason: 'Ajuste de stock por importación Excel',
                    userId,
                  },
                });
              }
            }

            if (supplierId && mode === 'CREATE_AND_UPDATE') {
              await tx.productSupplier.upsert({
                where: {
                  productId_supplierId: {
                    productId: matched.id,
                    supplierId,
                  },
                },
                update: { costPrice, isPrimary: true },
                create: {
                  productId: matched.id,
                  supplierId,
                  costPrice,
                  isPrimary: true,
                },
              });
            }
          });

          matched.costPrice = new Prisma.Decimal(costPrice);
          matched.salePrice = new Prisma.Decimal(salePrice);
          updatedCount += 1;
        } else {
          if (mode === 'UPDATE_PRICES_ONLY') {
            skippedCount += 1;
            continue;
          }

          const finalSku = cleanSku || allocateNextSku();
          const created = await this.prisma.$transaction(async (tx) => {
            const prod = await tx.product.create({
              data: {
                businessId,
                sku: finalSku,
                barcode: cleanBarcode || null,
                name: cleanName,
                brand: item.brand?.trim() || null,
                categoryId,
                costPrice,
                marginPercent,
                salePrice,
                ivaRate: item.ivaRate ?? 21,
                minStock: item.minStock ?? 0,
              },
            });

            if (defaultWarehouse) {
              const initialStock = item.stock ?? 0;
              await tx.stockBalance.create({
                data: {
                  productId: prod.id,
                  warehouseId: defaultWarehouse.id,
                  quantity: initialStock,
                },
              });
              if (initialStock > 0) {
                await tx.stockMovement.create({
                  data: {
                    productId: prod.id,
                    warehouseId: defaultWarehouse.id,
                    type: StockMovementType.ADJUSTMENT_IN,
                    quantityDelta: initialStock,
                    balanceAfter: initialStock,
                    unitCost: costPrice,
                    reason: 'Stock inicial por importación Excel',
                    userId,
                  },
                });
              }
            }

            if (supplierId) {
              await tx.productSupplier.create({
                data: {
                  productId: prod.id,
                  supplierId,
                  costPrice,
                  isPrimary: true,
                },
              });
            }

            return prod;
          });

          const entry = {
            id: created.id,
            sku: created.sku,
            barcode: created.barcode,
            costPrice: created.costPrice,
            marginPercent: created.marginPercent,
            salePrice: created.salePrice,
          };
          bySku.set(created.sku.toUpperCase(), entry);
          if (created.barcode) {
            byBarcode.set(created.barcode.trim(), entry);
          }
          createdCount += 1;
        }
      } catch (err) {
        errors.push({
          row: rowNum,
          sku: cleanSku || undefined,
          name: cleanName || undefined,
          message:
            err instanceof Error ? err.message : 'Error al procesar la fila.',
        });
      }
    }

    await this.auditService.log({
      userId,
      action: 'PRODUCTS_IMPORT_EXCEL',
      entity: 'Product',
      entityId: businessId,
      newData: {
        mode,
        totalRows: dto.items.length,
        created: createdCount,
        updated: updatedCount,
        skipped: skippedCount,
        errorCount: errors.length,
      },
    });

    return {
      created: createdCount,
      updated: updatedCount,
      skipped: skippedCount,
      errors,
    };
  }

  async bulkPriceUpdate(dto: BulkPriceUpdateDto, userId: string) {
    const businessId = this.tenantContext.getBusinessId();
    if (dto.percent === 0) {
      throw new BadRequestException('El porcentaje de actualización no puede ser 0.');
    }

    const where: Prisma.ProductWhereInput = {
      businessId,
      isActive: true,
      ...(dto.categoryId ? { categoryId: dto.categoryId } : {}),
      ...(dto.supplierId
        ? { suppliers: { some: { supplierId: dto.supplierId } } }
        : {}),
    };

    const products = await this.prisma.product.findMany({
      where,
      select: {
        id: true,
        costPrice: true,
        marginPercent: true,
        salePrice: true,
      },
    });

    if (products.length === 0) {
      return { updatedCount: 0, percent: dto.percent, roundTo: dto.roundTo ?? 0 };
    }

    const factor = 1 + dto.percent / 100;
    const applyToCost = dto.applyToCost !== false;
    const roundTo = dto.roundTo ?? 0;
    const reason =
      dto.reason?.trim() ||
      `Actualización masiva ${dto.percent > 0 ? '+' : ''}${dto.percent}%`;

    const applyRounding = (val: number): number => {
      if (roundTo > 0) {
        return Math.round(val / roundTo) * roundTo;
      }
      return Number(val.toFixed(2));
    };

    await this.prisma.$transaction(async (tx) => {
      for (const p of products) {
        const prevCost = Number(p.costPrice);
        const prevSale = Number(p.salePrice);
        const nextCost = applyToCost
          ? Number((prevCost * factor).toFixed(2))
          : prevCost;
        const nextSale = Math.max(0, applyRounding(prevSale * factor));
        const nextMargin =
          nextCost > 0
            ? Number((((nextSale - nextCost) / nextCost) * 100).toFixed(2))
            : Number(p.marginPercent);

        await tx.product.update({
          where: { id: p.id },
          data: {
            costPrice: nextCost,
            salePrice: nextSale,
            marginPercent: nextMargin,
          },
        });

        await tx.productPriceHistory.create({
          data: {
            productId: p.id,
            oldCostPrice: p.costPrice,
            newCostPrice: nextCost,
            oldSalePrice: p.salePrice,
            newSalePrice: nextSale,
            reason,
            userId,
          },
        });
      }
    });

    await this.auditService.log({
      userId,
      action: 'PRODUCTS_BULK_PRICE_UPDATE',
      entity: 'Product',
      entityId: businessId,
      newData: {
        updatedCount: products.length,
        percent: dto.percent,
        categoryId: dto.categoryId ?? null,
        supplierId: dto.supplierId ?? null,
        applyToCost,
        roundTo,
        reason,
      },
    });

    return {
      updatedCount: products.length,
      percent: dto.percent,
      roundTo,
    };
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

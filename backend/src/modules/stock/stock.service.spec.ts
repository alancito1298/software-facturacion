import { BadRequestException } from '@nestjs/common';
import { StockMovementType } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { StockService } from './stock.service.js';

describe('StockService', () => {
  const createService = () => {
    const tx = {
      warehouse: {
        findUnique: vi.fn(),
        findFirst: vi.fn().mockResolvedValue({ id: 'wh-main' }),
        create: vi.fn(),
      },
      fiscalConfig: {
        findFirst: vi.fn().mockResolvedValue({ allowNegativeStock: false }),
      },
      product: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      stockBalance: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
      },
      stockMovement: {
        create: vi.fn(),
      },
      productPriceHistory: {
        create: vi.fn(),
      },
    };

    const prisma = {
      $transaction: vi.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
    };
    const auditService = {
      log: vi.fn().mockResolvedValue(undefined),
    };
    const tenantContext = {
      getBusinessId: vi.fn().mockReturnValue('biz-main'),
    };

    const service = new StockService(
      prisma as never,
      auditService as never,
      tenantContext as never,
    );
    return { service, tx, auditService };
  };

  it('bloquea ajuste negativo si supera el stock disponible y allowNegativeStock es false', async () => {
    const { service, tx } = createService();
    tx.product.findUnique.mockResolvedValue({
      id: 'prod-1',
      sku: 'FER-001',
      name: 'Martillo Galponero',
    });
    tx.stockBalance.findUnique.mockResolvedValue({ quantity: 3 });

    await expect(
      service.recordAdjustment(
        {
          productId: 'prod-1',
          type: StockMovementType.ADJUSTMENT_OUT,
          quantity: 5,
          reason: 'Rotura en depósito',
        },
        'user-admin',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('registra compra incrementando saldo y crea movimiento PURCHASE_IN', async () => {
    const { service, tx, auditService } = createService();
    tx.product.findUnique.mockResolvedValue({
      id: 'prod-1',
      sku: 'FER-001',
      name: 'Martillo Galponero',
      costPrice: 1000,
      salePrice: 1500,
    });
    tx.stockBalance.findUnique.mockResolvedValue({ quantity: 10 });
    tx.stockBalance.upsert.mockResolvedValue({ quantity: 30 });
    tx.stockMovement.create.mockResolvedValue({
      id: 'mov-1',
      quantityDelta: 20,
      balanceAfter: 30,
      type: StockMovementType.PURCHASE_IN,
    });

    const result = await service.recordPurchase(
      {
        productId: 'prod-1',
        quantity: 20,
        unitCost: 1100,
        updateProductCost: true,
        reason: 'Factura compra #102',
      },
      'user-admin',
    );

    expect(result.balanceAfter).toBe(30);
    expect(tx.product.update).toHaveBeenCalledWith({
      where: { id: 'prod-1' },
      data: { costPrice: 1100 },
    });
    expect(tx.productPriceHistory.create).toHaveBeenCalledTimes(1);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'STOCK_PURCHASE' }),
    );
  });
});

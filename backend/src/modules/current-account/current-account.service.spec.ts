import { BadRequestException } from '@nestjs/common';
import { CurrentAccountMovementType } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { CurrentAccountService } from './current-account.service.js';

describe('CurrentAccountService', () => {
  const createService = () => {
    const tx = {
      customer: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      customerPayment: {
        aggregate: vi.fn().mockResolvedValue({ _max: { receiptNumber: 10 } }),
        create: vi.fn(),
      },
      currentAccountMovement: {
        create: vi.fn(),
      },
    };
    const prisma = {
      $transaction: vi.fn((cb: (c: typeof tx) => unknown) => cb(tx)),
    };
    const auditService = { log: vi.fn().mockResolvedValue(undefined) };
    const tenantContext = { getBusinessId: vi.fn().mockReturnValue('biz-1') };

    const service = new CurrentAccountService(
      prisma as never,
      auditService as never,
      tenantContext as never,
    );
    return { service, tx, auditService };
  };

  it('bloquea cargo en cuenta corriente si supera el límite de crédito', async () => {
    const { service, tx } = createService();
    tx.customer.findUnique.mockResolvedValue({
      id: 'cust-1',
      isGenericFinal: false,
      currentBalance: 90000,
      creditLimit: 100000,
    });

    await expect(
      service.applyMovementInTx(tx as never, {
        customerId: 'cust-1',
        type: CurrentAccountMovementType.DEBIT_SALE,
        amountDelta: 15000,
        description: 'Venta en cta cte',
        userId: 'user-1',
        checkCreditLimit: true,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('registra pago parcial generando recibo correlativo y reduciendo deuda', async () => {
    const { service, tx, auditService } = createService();
    tx.customer.findUnique.mockResolvedValue({
      id: 'cust-1',
      isGenericFinal: false,
      currentBalance: 50000,
      creditLimit: 200000,
    });
    tx.customerPayment.create.mockResolvedValue({
      id: 'pay-1',
      receiptNumber: 11,
      amount: 20000,
      method: 'EFECTIVO',
    });
    tx.currentAccountMovement.create.mockResolvedValue({
      id: 'mov-1',
      amountDelta: -20000,
      balanceAfter: 30000,
    });

    const res = await service.recordPayment(
      'cust-1',
      { amount: 20000, method: 'EFECTIVO' },
      'user-1',
    );

    expect(res.payment.receiptNumber).toBe(11);
    expect(tx.customer.update).toHaveBeenCalledWith({
      where: { id: 'cust-1' },
      data: { currentBalance: 30000 },
    });
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CURRENT_ACCOUNT_PAYMENT' }),
    );
  });
});

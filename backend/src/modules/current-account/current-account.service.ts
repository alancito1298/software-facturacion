import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CurrentAccountMovementType,
  Prisma,
} from '@prisma/client';
import { TenantContextService } from '../../common/tenant/tenant-context.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { RecordCustomerPaymentDto } from './dto/current-account.dto.js';

@Injectable()
export class CurrentAccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantContext: TenantContextService,
  ) {}

  async getAccountStatement(customerId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });
    if (!customer) {
      throw new NotFoundException('Cliente no encontrado.');
    }

    const movements = await this.prisma.currentAccountMovement.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        document: {
          select: {
            id: true,
            type: true,
            pointOfSale: true,
            number: true,
            status: true,
          },
        },
        payment: {
          select: {
            id: true,
            receiptNumber: true,
            method: true,
            reference: true,
          },
        },
        user: { select: { id: true, fullName: true, username: true } },
      },
    });

    return {
      customer: {
        id: customer.id,
        businessName: customer.businessName,
        docType: customer.docType,
        docNumber: customer.docNumber,
        ivaCondition: customer.ivaCondition,
        creditLimit: customer.creditLimit,
        currentBalance: customer.currentBalance,
      },
      movements,
    };
  }

  async recordPayment(
    customerId: string,
    dto: RecordCustomerPaymentDto,
    userId: string,
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      const customer = await tx.customer.findUnique({
        where: { id: customerId },
      });
      if (!customer) {
        throw new NotFoundException('Cliente no encontrado.');
      }
      if (customer.isGenericFinal) {
        throw new BadRequestException(
          'El cliente Consumidor Final genérico no opera con cuenta corriente.',
        );
      }

      const lastReceipt = await tx.customerPayment.aggregate({
        _max: { receiptNumber: true },
      });
      const receiptNumber = (lastReceipt._max.receiptNumber ?? 0) + 1;

      const businessId = this.tenantContext.getBusinessId();
      const payment = await tx.customerPayment.create({
        data: {
          businessId,
          receiptNumber,
          customerId,
          amount: dto.amount,
          method: dto.method,
          reference: dto.reference?.trim() || null,
          notes: dto.notes?.trim() || null,
          userId,
        },
      });

      const movement = await this.applyMovementInTx(tx, {
        customerId,
        type: CurrentAccountMovementType.CREDIT_PAYMENT,
        amountDelta: -dto.amount,
        paymentId: payment.id,
        description: `Recibo #${String(receiptNumber).padStart(6, '0')} (${dto.method})`,
        userId,
        checkCreditLimit: false,
      });

      return { payment, movement };
    });

    await this.auditService.log({
      userId,
      action: 'CURRENT_ACCOUNT_PAYMENT',
      entity: 'CustomerPayment',
      entityId: result.payment.id,
      newData: result.payment,
    });

    return result;
  }

  /**
   * Método reutilizable dentro de transacciones Prisma (ej. ventas a cuenta corriente o NC).
   */
  async applyMovementInTx(
    tx: Prisma.TransactionClient,
    params: {
      customerId: string;
      type: CurrentAccountMovementType;
      amountDelta: number;
      documentId?: string;
      paymentId?: string;
      description: string;
      userId: string;
      checkCreditLimit: boolean;
    },
  ) {
    const customer = await tx.customer.findUnique({
      where: { id: params.customerId },
    });

    if (!customer) {
      throw new NotFoundException('Cliente no encontrado.');
    }

    if (customer.isGenericFinal) {
      throw new BadRequestException(
        'No se puede operar en cuenta corriente con Consumidor Final genérico. Seleccioná un cliente nominado.',
      );
    }

    const currentBalance = Number(customer.currentBalance);
    const nextBalance = Number((currentBalance + params.amountDelta).toFixed(2));

    if (
      params.checkCreditLimit &&
      params.amountDelta > 0 &&
      customer.creditLimit !== null &&
      nextBalance > Number(customer.creditLimit)
    ) {
      throw new BadRequestException(
        `El saldo proyectado ($ ${nextBalance.toFixed(2)}) supera el límite de crédito asignado ($ ${Number(customer.creditLimit).toFixed(2)}).`,
      );
    }

    await tx.customer.update({
      where: { id: params.customerId },
      data: { currentBalance: nextBalance },
    });

    return tx.currentAccountMovement.create({
      data: {
        customerId: params.customerId,
        type: params.type,
        amountDelta: params.amountDelta,
        balanceAfter: nextBalance,
        documentId: params.documentId,
        paymentId: params.paymentId,
        description: params.description,
        userId: params.userId,
      },
    });
  }
}

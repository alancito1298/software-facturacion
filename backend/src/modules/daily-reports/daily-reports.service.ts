import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CashMovementType,
  DailyReportStatus,
  DocumentStatus,
  DocumentType,
  PaymentMethod,
} from '@prisma/client';
import { TenantContextService } from '../../common/tenant/tenant-context.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import {
  CloseDailyReportDto,
  CreateCashMovementDto,
  UpdateDailyReportDto,
} from './dto/daily-report.dto.js';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

const INVOICE_TYPES = new Set<DocumentType>([
  DocumentType.FACTURA_A,
  DocumentType.FACTURA_B,
  DocumentType.FACTURA_C,
  DocumentType.NOTA_DEBITO_A,
  DocumentType.NOTA_DEBITO_B,
  DocumentType.NOTA_DEBITO_C,
  DocumentType.NOTA_DEBITO_INTERNA,
]);

const CREDIT_NOTE_TYPES = new Set<DocumentType>([
  DocumentType.NOTA_CREDITO_A,
  DocumentType.NOTA_CREDITO_B,
  DocumentType.NOTA_CREDITO_C,
  DocumentType.NOTA_CREDITO_INTERNA,
]);

@Injectable()
export class DailyReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantContext: TenantContextService,
  ) {}

  private getBusinessId(): string {
    return this.tenantContext.getBusinessId();
  }

  getTodayArgentinaDate(): string {
    const now = new Date();
    const ar = new Date(now.getTime() - 3 * 60 * 60 * 1000);
    return ar.toISOString().slice(0, 10);
  }

  normalizeDateParam(raw?: string): string {
    if (!raw || raw.trim().toLowerCase() === 'today') {
      return this.getTodayArgentinaDate();
    }
    const trimmed = raw.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      throw new BadRequestException(
        'La fecha debe tener formato YYYY-MM-DD (ej. 2026-12-22).',
      );
    }
    return trimmed;
  }

  private getArgentinaDayBounds(dateStr: string): { start: Date; end: Date } {
    // Argentina UTC-3 todo el año (sin DST)
    const start = new Date(`${dateStr}T00:00:00.000-03:00`);
    const end = new Date(`${dateStr}T23:59:59.999-03:00`);
    return { start, end };
  }

  async listHistory(limit = 31) {
    const businessId = this.getBusinessId();
    const take = Math.min(Math.max(Number(limit) || 31, 1), 120);
    return this.prisma.dailyReport.findMany({
      where: { businessId },
      orderBy: { reportDate: 'desc' },
      take,
      include: {
        _count: { select: { movements: true } },
      },
    });
  }

  /**
   * Obtiene o crea el Parte Diario de la fecha indicada, sincroniza los totales reales
   * del día (si está abierto o si forceSync=true) y devuelve también el detalle del día.
   */
  async getOrSyncByDate(rawDate: string, userId?: string, forceSync = false) {
    const businessId = this.getBusinessId();
    const reportDate = this.normalizeDateParam(rawDate);
    const { start, end } = this.getArgentinaDayBounds(reportDate);

    let report = await this.prisma.dailyReport.findFirst({
      where: { businessId, reportDate },
    });

    if (!report) {
      report = await this.prisma.dailyReport.create({
        data: {
          businessId,
          reportDate,
          openedById: userId ?? null,
        },
      });
    }

    const [documents, customerPayments, movements] = await Promise.all([
      this.prisma.document.findMany({
        where: {
          businessId,
          issueDate: { gte: start, lte: end },
          status: { notIn: [DocumentStatus.ANULADO, DocumentStatus.DRAFT] },
        },
        orderBy: { issueDate: 'desc' },
        include: {
          payments: true,
          arcaAuth: { select: { cae: true, environment: true } },
          user: { select: { id: true, fullName: true, username: true } },
        },
      }),
      this.prisma.customerPayment.findMany({
        where: {
          businessId,
          createdAt: { gte: start, lte: end },
        },
        orderBy: { createdAt: 'desc' },
        include: {
          customer: { select: { id: true, businessName: true } },
          user: { select: { id: true, fullName: true, username: true } },
        },
      }),
      this.prisma.cashMovement.findMany({
        where: { dailyReportId: report.id },
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, fullName: true, username: true } },
        },
      }),
    ]);

    if (report.status === DailyReportStatus.OPEN || forceSync) {
      let salesCount = 0;
      let invoicesTotal = 0;
      let remitosTotal = 0;
      let creditNotesTotal = 0;
      let budgetsCount = 0;

      let cashSalesTotal = 0;
      let transferSalesTotal = 0;
      let debitSalesTotal = 0;
      let creditSalesTotal = 0;
      let currentAccountTotal = 0;

      for (const doc of documents) {
        const amount = Number(doc.totalAmount);

        if (doc.type === DocumentType.PRESUPUESTO) {
          budgetsCount++;
          continue;
        }

        if (CREDIT_NOTE_TYPES.has(doc.type)) {
          creditNotesTotal += amount;
          continue;
        }

        if (doc.type === DocumentType.REMITO) {
          salesCount++;
          remitosTotal += amount;
        } else if (INVOICE_TYPES.has(doc.type)) {
          salesCount++;
          invoicesTotal += amount;
        }

        for (const p of doc.payments) {
          const pAmt = Number(p.amount);
          switch (p.method) {
            case PaymentMethod.EFECTIVO:
              cashSalesTotal += pAmt;
              break;
            case PaymentMethod.TRANSFERENCIA:
              transferSalesTotal += pAmt;
              break;
            case PaymentMethod.TARJETA_DEBITO:
              debitSalesTotal += pAmt;
              break;
            case PaymentMethod.TARJETA_CREDITO:
              creditSalesTotal += pAmt;
              break;
            case PaymentMethod.CUENTA_CORRIENTE:
              currentAccountTotal += pAmt;
              break;
          }
        }
      }

      let customerPaymentsTotal = 0;
      let customerPaymentsCash = 0;
      for (const cp of customerPayments) {
        const amt = Number(cp.amount);
        customerPaymentsTotal += amt;
        if (cp.method === PaymentMethod.EFECTIVO) {
          customerPaymentsCash += amt;
        }
      }

      let manualIncomeTotal = 0;
      let manualExpenseTotal = 0;
      let manualIncomeCash = 0;
      let manualExpenseCash = 0;
      for (const mv of movements) {
        const amt = Number(mv.amount);
        if (mv.type === CashMovementType.INCOME) {
          manualIncomeTotal += amt;
          if (mv.method === PaymentMethod.EFECTIVO) manualIncomeCash += amt;
        } else {
          manualExpenseTotal += amt;
          if (mv.method === PaymentMethod.EFECTIVO) manualExpenseCash += amt;
        }
      }

      const openingBalance = Number(report.openingBalance);
      const netSalesTotal = round2(
        invoicesTotal + remitosTotal - creditNotesTotal,
      );
      const expectedCash = round2(
        openingBalance +
          cashSalesTotal +
          customerPaymentsCash +
          manualIncomeCash -
          manualExpenseCash,
      );
      const cashDifference =
        report.countedCash !== null
          ? round2(Number(report.countedCash) - expectedCash)
          : 0;

      report = await this.prisma.dailyReport.update({
        where: { id: report.id },
        data: {
          salesCount,
          invoicesTotal: round2(invoicesTotal),
          remitosTotal: round2(remitosTotal),
          creditNotesTotal: round2(creditNotesTotal),
          budgetsCount,
          netSalesTotal,
          cashSalesTotal: round2(cashSalesTotal),
          transferSalesTotal: round2(transferSalesTotal),
          debitSalesTotal: round2(debitSalesTotal),
          creditSalesTotal: round2(creditSalesTotal),
          currentAccountTotal: round2(currentAccountTotal),
          customerPaymentsTotal: round2(customerPaymentsTotal),
          customerPaymentsCash: round2(customerPaymentsCash),
          manualIncomeTotal: round2(manualIncomeTotal),
          manualExpenseTotal: round2(manualExpenseTotal),
          manualIncomeCash: round2(manualIncomeCash),
          manualExpenseCash: round2(manualExpenseCash),
          expectedCash,
          cashDifference,
          lastSyncedAt: new Date(),
        },
      });
    }

    return {
      report,
      movements,
      documents: documents.map((d) => ({
        id: d.id,
        type: d.type,
        status: d.status,
        pointOfSale: d.pointOfSale,
        number: d.number,
        issueDate: d.issueDate,
        customerName: d.customerName,
        totalAmount: d.totalAmount,
        cae: d.arcaAuth?.cae ?? null,
        payments: d.payments.map((p) => ({
          method: p.method,
          amount: p.amount,
        })),
        user: d.user,
      })),
      customerPayments: customerPayments.map((cp) => ({
        id: cp.id,
        receiptNumber: cp.receiptNumber,
        customerName: cp.customer.businessName,
        amount: cp.amount,
        method: cp.method,
        reference: cp.reference,
        createdAt: cp.createdAt,
        user: cp.user,
      })),
    };
  }

  async updateReport(
    rawDate: string,
    dto: UpdateDailyReportDto,
    userId: string,
  ) {
    const reportDate = this.normalizeDateParam(rawDate);
    const current = await this.getOrSyncByDate(reportDate, userId);

    if (current.report.status === DailyReportStatus.CLOSED) {
      throw new BadRequestException(
        'Este parte diario está cerrado. Reabrilo primero si necesitás modificarlo.',
      );
    }

    const nextOpening =
      dto.openingBalance !== undefined
        ? round2(dto.openingBalance)
        : Number(current.report.openingBalance);
    const nextCounted =
      dto.countedCash !== undefined
        ? dto.countedCash === null
          ? null
          : round2(dto.countedCash)
        : current.report.countedCash !== null
          ? Number(current.report.countedCash)
          : null;

    await this.prisma.dailyReport.update({
      where: { id: current.report.id },
      data: {
        openingBalance: nextOpening,
        countedCash: nextCounted,
        notes:
          dto.notes !== undefined
            ? dto.notes?.trim() || null
            : current.report.notes,
      },
    });

    await this.auditService.log({
      userId,
      action: 'DAILY_REPORT_UPDATE',
      entity: 'DailyReport',
      entityId: current.report.id,
      newData: {
        reportDate,
        openingBalance: nextOpening,
        countedCash: nextCounted,
      },
    });

    return this.getOrSyncByDate(reportDate, userId, true);
  }

  async addMovement(
    rawDate: string,
    dto: CreateCashMovementDto,
    userId: string,
  ) {
    const reportDate = this.normalizeDateParam(rawDate);
    const current = await this.getOrSyncByDate(reportDate, userId);

    if (current.report.status === DailyReportStatus.CLOSED) {
      throw new BadRequestException(
        'No podés agregar movimientos a un parte diario cerrado. Reabrilo primero.',
      );
    }

    const movement = await this.prisma.cashMovement.create({
      data: {
        dailyReportId: current.report.id,
        type: dto.type,
        amount: round2(dto.amount),
        method: dto.method ?? PaymentMethod.EFECTIVO,
        category: dto.category?.trim() || null,
        description: dto.description.trim(),
        userId,
      },
    });

    await this.auditService.log({
      userId,
      action: 'CASH_MOVEMENT_CREATE',
      entity: 'CashMovement',
      entityId: movement.id,
      newData: {
        reportDate,
        type: movement.type,
        amount: movement.amount,
        description: movement.description,
      },
    });

    return this.getOrSyncByDate(reportDate, userId, true);
  }

  async deleteMovement(rawDate: string, movementId: string, userId: string) {
    const reportDate = this.normalizeDateParam(rawDate);
    const current = await this.getOrSyncByDate(reportDate, userId);

    if (current.report.status === DailyReportStatus.CLOSED) {
      throw new BadRequestException(
        'No podés eliminar movimientos de un parte diario cerrado.',
      );
    }

    const existing = await this.prisma.cashMovement.findFirst({
      where: { id: movementId, dailyReportId: current.report.id },
    });
    if (!existing) {
      throw new NotFoundException('Movimiento de caja no encontrado.');
    }

    await this.prisma.cashMovement.delete({ where: { id: existing.id } });

    await this.auditService.log({
      userId,
      action: 'CASH_MOVEMENT_DELETE',
      entity: 'CashMovement',
      entityId: existing.id,
      oldData: {
        reportDate,
        type: existing.type,
        amount: existing.amount,
        description: existing.description,
      },
    });

    return this.getOrSyncByDate(reportDate, userId, true);
  }

  async closeReport(
    rawDate: string,
    dto: CloseDailyReportDto,
    userId: string,
  ) {
    const reportDate = this.normalizeDateParam(rawDate);
    const synced = await this.getOrSyncByDate(reportDate, userId, true);

    const countedCash =
      dto.countedCash !== undefined
        ? round2(dto.countedCash)
        : synced.report.countedCash !== null
          ? Number(synced.report.countedCash)
          : Number(synced.report.expectedCash);

    const expectedCash = Number(synced.report.expectedCash);
    const cashDifference = round2(countedCash - expectedCash);

    await this.prisma.dailyReport.update({
      where: { id: synced.report.id },
      data: {
        status: DailyReportStatus.CLOSED,
        countedCash,
        cashDifference,
        notes:
          dto.notes !== undefined
            ? dto.notes?.trim() || null
            : synced.report.notes,
        closedById: userId,
        closedAt: new Date(),
      },
    });

    await this.auditService.log({
      userId,
      action: 'DAILY_REPORT_CLOSE',
      entity: 'DailyReport',
      entityId: synced.report.id,
      newData: { reportDate, countedCash, expectedCash, cashDifference },
    });

    return this.getOrSyncByDate(reportDate, userId, false);
  }

  async reopenReport(rawDate: string, userId: string) {
    const businessId = this.getBusinessId();
    const reportDate = this.normalizeDateParam(rawDate);
    const report = await this.prisma.dailyReport.findFirst({
      where: { businessId, reportDate },
    });

    if (!report) {
      throw new NotFoundException('Parte diario no encontrado.');
    }

    await this.prisma.dailyReport.update({
      where: { id: report.id },
      data: {
        status: DailyReportStatus.OPEN,
        closedById: null,
        closedAt: null,
      },
    });

    await this.auditService.log({
      userId,
      action: 'DAILY_REPORT_REOPEN',
      entity: 'DailyReport',
      entityId: report.id,
      newData: { reportDate },
    });

    return this.getOrSyncByDate(reportDate, userId, true);
  }
}

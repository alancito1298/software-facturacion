import { Injectable } from '@nestjs/common';
import { DocumentStatus, DocumentType } from '@prisma/client';
import { TenantContextService } from '../../common/tenant/tenant-context.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { FiscalConfigService } from '../fiscal-config/fiscal-config.service.js';
import { StockService } from '../stock/stock.service.js';

export type CertAlertLevel =
  | 'NONE'
  | 'INFO_30D'
  | 'WARNING_15D'
  | 'CRITICAL_7D'
  | 'EXPIRED';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stockService: StockService,
    private readonly fiscalConfigService: FiscalConfigService,
    private readonly tenantContext: TenantContextService,
  ) {}

  async getSummary() {
    const businessId = this.tenantContext.getBusinessId();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      totalActiveProducts,
      lowStockAlerts,
      todaySalesAgg,
      pendingArcaCount,
      fiscalConfig,
    ] = await Promise.all([
      this.prisma.product.count({ where: { businessId, isActive: true } }),
      this.stockService.getLowStockAlerts(),
      this.prisma.document.aggregate({
        where: {
          businessId,
          issueDate: { gte: startOfToday },
          type: {
            in: [
              DocumentType.FACTURA_A,
              DocumentType.FACTURA_B,
              DocumentType.FACTURA_C,
              DocumentType.REMITO,
            ],
          },
          status: {
            in: [
              DocumentStatus.AUTORIZADO,
              DocumentStatus.EMITIDO,
              DocumentStatus.PENDIENTE_ARCA,
            ],
          },
        },
        _count: { id: true },
        _sum: { totalAmount: true },
      }),
      this.prisma.document.count({
        where: { businessId, status: DocumentStatus.PENDIENTE_ARCA },
      }),
      this.fiscalConfigService.getConfig(),
    ]);

    const { certDaysRemaining, certAlertLevel } = this.evaluateCertAlert(
      fiscalConfig.certExpiresAt,
    );

    return {
      totalActiveProducts,
      lowStockCount: lowStockAlerts.length,
      lowStockTopAlerts: lowStockAlerts.slice(0, 8),
      todaySalesCount: todaySalesAgg._count.id,
      todaySalesTotal: Number(todaySalesAgg._sum.totalAmount ?? 0),
      pendingArcaCount,
      arca: {
        environment: fiscalConfig.arcaEnvironment,
        pointOfSale: fiscalConfig.pointOfSale,
        ivaCondition: fiscalConfig.ivaCondition,
        hasCertificate: fiscalConfig.hasCertificate,
        certExpiresAt: fiscalConfig.certExpiresAt,
        certDaysRemaining,
        certAlertLevel,
      },
    };
  }

  evaluateCertAlert(certExpiresAt: Date | null): {
    certDaysRemaining: number | null;
    certAlertLevel: CertAlertLevel;
  } {
    if (!certExpiresAt) {
      return { certDaysRemaining: null, certAlertLevel: 'NONE' };
    }

    const days = Math.ceil(
      (certExpiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24),
    );

    if (days <= 0) {
      return { certDaysRemaining: days, certAlertLevel: 'EXPIRED' };
    }
    if (days <= 7) {
      return { certDaysRemaining: days, certAlertLevel: 'CRITICAL_7D' };
    }
    if (days <= 15) {
      return { certDaysRemaining: days, certAlertLevel: 'WARNING_15D' };
    }
    if (days <= 30) {
      return { certDaysRemaining: days, certAlertLevel: 'INFO_30D' };
    }
    return { certDaysRemaining: days, certAlertLevel: 'NONE' };
  }
}

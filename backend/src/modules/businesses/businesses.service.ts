import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ArcaEnvironment,
  DocIdentityType,
  DocumentStatus,
  DocumentTemplateKind,
  DocumentType,
  EmitterIvaCondition,
  IvaCondition,
  UserRole,
} from '@prisma/client';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CreateBusinessDto, UpdateBusinessDto } from './dto/business.dto.js';

@Injectable()
export class BusinessesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async findAll(user: AuthenticatedUser) {
    if (user.role !== UserRole.ADMIN) {
      const dbUser = await this.prisma.user.findUnique({
        where: { id: user.id },
        select: { businessId: true },
      });
      if (!dbUser?.businessId) return [];
      const biz = await this.prisma.business.findUnique({
        where: { id: dbUser.businessId },
        include: {
          _count: {
            select: { users: true, products: true, documents: true },
          },
        },
      });
      return biz ? [biz] : [];
    }

    return this.prisma.business.findMany({
      orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
      include: {
        _count: {
          select: { users: true, products: true, documents: true },
        },
      },
    });
  }

  async create(dto: CreateBusinessDto, userId: string) {
    const rawCode =
      dto.code?.trim() ||
      dto.name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 20);

    const code = (rawCode || `COM-${Date.now().toString().slice(-4)}`).toUpperCase();
    const existingCode = await this.prisma.business.findUnique({
      where: { code },
    });
    if (existingCode) {
      throw new BadRequestException(
        `Ya existe un comercio con el código "${code}". Elegí otro código.`,
      );
    }

    const normalizedCuit = dto.cuit?.replace(/\D/g, '') || null;

    const created = await this.prisma.$transaction(async (tx) => {
      const business = await tx.business.create({
        data: {
          code,
          name: dto.name.trim(),
          cuit: normalizedCuit,
          address: dto.address?.trim() || null,
          phone: dto.phone?.trim() || null,
          isActive: true,
        },
      });

      // Inicializar entorno aislado del nuevo comercio
      await tx.warehouse.create({
        data: {
          businessId: business.id,
          code: 'MAIN',
          name: 'Depósito Principal',
          isDefault: true,
          isActive: true,
        },
      });

      await tx.customer.create({
        data: {
          businessId: business.id,
          businessName: 'Consumidor Final',
          docType: DocIdentityType.SIN_IDENTIFICAR,
          docNumber: null,
          ivaCondition: IvaCondition.CONSUMIDOR_FINAL,
          isGenericFinal: true,
        },
      });

      await tx.fiscalConfig.create({
        data: {
          businessId: business.id,
          name: `Perfil Principal - ${business.name}`,
          isActive: true,
          cuit: normalizedCuit || '20111111112',
          businessName: business.name,
          tradeName: business.name,
          ivaCondition: EmitterIvaCondition.MONOTRIBUTISTA,
          fiscalAddress: business.address || 'Sin domicilio configurado',
          pointOfSale: 1,
          arcaEnvironment: ArcaEnvironment.MOCK,
          allowNegativeStock: false,
        },
      });

      await tx.documentSequence.createMany({
        data: [
          DocumentType.REMITO,
          DocumentType.PRESUPUESTO,
          DocumentType.NOTA_CREDITO_INTERNA,
          DocumentType.NOTA_DEBITO_INTERNA,
        ].map((type) => ({
          businessId: business.id,
          pointOfSale: 1,
          type,
          lastNumber: 0,
        })),
      });

      await tx.documentTemplate.createMany({
        data: [
          {
            businessId: business.id,
            kind: DocumentTemplateKind.FACTURA,
            headerSubtitle: 'Comprobante Electrónico Oficial',
            primaryColor: '#18181b',
            accentColor: '#f59e0b',
            footerText: '¡Gracias por su compra!',
            defaultFormat: 'A4',
          },
          {
            businessId: business.id,
            kind: DocumentTemplateKind.REMITO,
            customTitle: 'REMITO DE ENTREGA',
            headerSubtitle: 'Documento no válido como factura',
            primaryColor: '#1e293b',
            accentColor: '#0284c7',
            showIvaBreakdown: false,
            showSignatureLine: true,
            termsText: 'Mercadería entregada en conformidad. Documento no fiscal.',
            footerText: 'Conserve este remito para cambios o reclamos.',
            defaultFormat: 'A4',
          },
          {
            businessId: business.id,
            kind: DocumentTemplateKind.PRESUPUESTO,
            customTitle: 'PRESUPUESTO',
            headerSubtitle: 'Cotización — Documento no fiscal',
            primaryColor: '#0f172a',
            accentColor: '#16a34a',
            showIvaBreakdown: false,
            showPaymentMethods: false,
            validityDays: 15,
            termsText: 'Precios sujetos a modificación sin previo aviso.',
            footerText: '¡Gracias por consultarnos!',
            defaultFormat: 'A4',
          },
        ],
      });

      return business;
    });

    await this.auditService.log({
      userId,
      action: 'BUSINESS_CREATE',
      entity: 'Business',
      entityId: created.id,
      newData: { code: created.code, name: created.name },
    });

    return this.prisma.business.findUnique({
      where: { id: created.id },
      include: {
        _count: {
          select: { users: true, products: true, documents: true },
        },
      },
    });
  }

  async update(id: string, dto: UpdateBusinessDto, userId: string) {
    const existing = await this.prisma.business.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Comercio no encontrado.');
    }

    const updated = await this.prisma.business.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        cuit:
          dto.cuit !== undefined
            ? dto.cuit?.replace(/\D/g, '') || null
            : undefined,
        address:
          dto.address !== undefined ? dto.address?.trim() || null : undefined,
        phone: dto.phone !== undefined ? dto.phone?.trim() || null : undefined,
        isActive: dto.isActive,
      },
      include: {
        _count: {
          select: { users: true, products: true, documents: true },
        },
      },
    });

    await this.auditService.log({
      userId,
      action: 'BUSINESS_UPDATE',
      entity: 'Business',
      entityId: id,
      newData: { name: updated.name, isActive: updated.isActive },
    });

    return updated;
  }

  async getAdminMonitor() {
    const now = new Date();
    const arNow = new Date(now.getTime() - 3 * 60 * 60 * 1000);
    const todayDate = arNow.toISOString().slice(0, 10);
    const monthPrefix = todayDate.slice(0, 7);

    const todayStart = new Date(`${todayDate}T00:00:00.000-03:00`);
    const monthStart = new Date(`${monthPrefix}-01T00:00:00.000-03:00`);

    const saleTypes: DocumentType[] = [
      DocumentType.FACTURA_A,
      DocumentType.FACTURA_B,
      DocumentType.FACTURA_C,
      DocumentType.REMITO,
    ];
    const validSaleStatuses: DocumentStatus[] = [
      DocumentStatus.AUTORIZADO,
      DocumentStatus.EMITIDO,
      DocumentStatus.PENDIENTE_ARCA,
    ];

    const [
      businesses,
      fiscalConfigs,
      monthDocs,
      pendingArcaDocs,
      todayReports,
      products,
      customers,
      users,
    ] = await Promise.all([
      this.prisma.business.findMany({
        orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
      }),
      this.prisma.fiscalConfig.findMany({
        orderBy: [{ isActive: 'desc' }, { updatedAt: 'desc' }],
      }),
      this.prisma.document.findMany({
        where: {
          issueDate: { gte: monthStart },
          type: { in: saleTypes },
          status: { in: validSaleStatuses },
        },
        select: {
          businessId: true,
          totalAmount: true,
          issueDate: true,
        },
      }),
      this.prisma.document.groupBy({
        by: ['businessId'],
        where: {
          status: {
            in: [DocumentStatus.PENDIENTE_ARCA, DocumentStatus.RECHAZADO_ARCA],
          },
        },
        _count: { id: true },
      }),
      this.prisma.dailyReport.findMany({
        where: { reportDate: todayDate },
        select: {
          businessId: true,
          status: true,
          expectedCash: true,
          cashDifference: true,
        },
      }),
      this.prisma.product.findMany({
        where: { isActive: true },
        select: {
          businessId: true,
          minStock: true,
          stockBalances: { select: { quantity: true } },
        },
      }),
      this.prisma.customer.findMany({
        where: { isActive: true, isGenericFinal: false },
        select: {
          businessId: true,
          currentBalance: true,
        },
      }),
      this.prisma.user.findMany({
        select: {
          businessId: true,
          role: true,
          isActive: true,
        },
      }),
    ]);

    const pendingMap = new Map<string, number>();
    for (const row of pendingArcaDocs) {
      if (row.businessId) pendingMap.set(row.businessId, row._count.id);
    }

    const reportMap = new Map(
      todayReports
        .filter((r) => Boolean(r.businessId))
        .map((r) => [r.businessId!, r]),
    );

    const fiscalByBiz = new Map<string, (typeof fiscalConfigs)[number]>();
    for (const fc of fiscalConfigs) {
      if (fc.businessId && !fiscalByBiz.has(fc.businessId)) {
        fiscalByBiz.set(fc.businessId, fc);
      }
    }

    const items = businesses.map((biz) => {
      const fc = fiscalByBiz.get(biz.id);
      const hasCertificate = Boolean(
        (fc?.certPem && fc?.encryptedKeyPem) || (fc?.certPath && fc?.keyPath),
      );
      const certDaysRemaining = fc?.certExpiresAt
        ? Math.ceil(
            (fc.certExpiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24),
          )
        : null;

      let todaySalesCount = 0;
      let todaySalesTotal = 0;
      let monthSalesCount = 0;
      let monthSalesTotal = 0;
      let lastSaleAt: Date | null = null;

      for (const d of monthDocs) {
        if (d.businessId !== biz.id) continue;
        const amt = Number(d.totalAmount);
        monthSalesCount++;
        monthSalesTotal += amt;
        if (d.issueDate >= todayStart) {
          todaySalesCount++;
          todaySalesTotal += amt;
        }
        if (!lastSaleAt || d.issueDate > lastSaleAt) {
          lastSaleAt = d.issueDate;
        }
      }

      let productsCount = 0;
      let lowStockCount = 0;
      for (const p of products) {
        if (p.businessId !== biz.id) continue;
        productsCount++;
        const stock = p.stockBalances.reduce((s, b) => s + b.quantity, 0);
        if (stock <= p.minStock) lowStockCount++;
      }

      let customersCount = 0;
      let debtorsCount = 0;
      let totalCustomerDebt = 0;
      for (const c of customers) {
        if (c.businessId !== biz.id) continue;
        customersCount++;
        const bal = Number(c.currentBalance);
        if (bal > 0) {
          debtorsCount++;
          totalCustomerDebt += bal;
        }
      }

      let activeSellersCount = 0;
      let totalUsersCount = 0;
      for (const u of users) {
        if (u.businessId !== biz.id) continue;
        totalUsersCount++;
        if (u.isActive && u.role === UserRole.VENDEDOR) {
          activeSellersCount++;
        }
      }

      const dr = reportMap.get(biz.id);

      return {
        id: biz.id,
        code: biz.code,
        name: biz.name,
        cuit: biz.cuit,
        address: biz.address,
        phone: biz.phone,
        isActive: biz.isActive,
        arca: {
          environment: fc?.arcaEnvironment ?? ArcaEnvironment.MOCK,
          pointOfSale: fc?.pointOfSale ?? 1,
          hasCertificate,
          certExpiresAt: fc?.certExpiresAt?.toISOString() ?? null,
          certDaysRemaining,
        },
        todaySalesCount,
        todaySalesTotal: Math.round(todaySalesTotal * 100) / 100,
        monthSalesCount,
        monthSalesTotal: Math.round(monthSalesTotal * 100) / 100,
        pendingArcaCount: pendingMap.get(biz.id) ?? 0,
        lastSaleAt: lastSaleAt?.toISOString() ?? null,
        dailyReportToday: dr
          ? {
              status: dr.status,
              expectedCash: Number(dr.expectedCash),
              cashDifference: Number(dr.cashDifference),
            }
          : {
              status: 'NONE' as const,
              expectedCash: 0,
              cashDifference: 0,
            },
        productsCount,
        lowStockCount,
        customersCount,
        debtorsCount,
        totalCustomerDebt: Math.round(totalCustomerDebt * 100) / 100,
        activeSellersCount,
        totalUsersCount,
      };
    });

    const totals = items.reduce(
      (acc, b) => {
        acc.totalBusinesses++;
        if (b.isActive) acc.activeBusinesses++;
        acc.todaySalesCount += b.todaySalesCount;
        acc.todaySalesTotal += b.todaySalesTotal;
        acc.monthSalesCount += b.monthSalesCount;
        acc.monthSalesTotal += b.monthSalesTotal;
        acc.pendingArcaCount += b.pendingArcaCount;
        acc.totalCustomerDebt += b.totalCustomerDebt;
        acc.totalDebtorsCount += b.debtorsCount;
        acc.totalLowStockCount += b.lowStockCount;
        acc.totalActiveSellers += b.activeSellersCount;
        return acc;
      },
      {
        totalBusinesses: 0,
        activeBusinesses: 0,
        todaySalesCount: 0,
        todaySalesTotal: 0,
        monthSalesCount: 0,
        monthSalesTotal: 0,
        pendingArcaCount: 0,
        totalCustomerDebt: 0,
        totalDebtorsCount: 0,
        totalLowStockCount: 0,
        totalActiveSellers: 0,
      },
    );

    return {
      generatedAt: now.toISOString(),
      todayDate,
      totals: {
        ...totals,
        todaySalesTotal: Math.round(totals.todaySalesTotal * 100) / 100,
        monthSalesTotal: Math.round(totals.monthSalesTotal * 100) / 100,
        totalCustomerDebt: Math.round(totals.totalCustomerDebt * 100) / 100,
      },
      businesses: items,
    };
  }
}

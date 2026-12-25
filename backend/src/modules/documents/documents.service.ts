import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TenantContextService } from '../../common/tenant/tenant-context.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { DocumentTemplatesService } from '../document-templates/document-templates.service.js';
import { FiscalConfigService } from '../fiscal-config/fiscal-config.service.js';
import { DocumentQueryDto } from './dto/document-query.dto.js';
import { DocumentPdfService } from './services/document-pdf.service.js';

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly fiscalConfigService: FiscalConfigService,
    private readonly documentTemplatesService: DocumentTemplatesService,
    private readonly documentPdfService: DocumentPdfService,
    private readonly tenantContext: TenantContextService,
  ) {}

  async findAll(query: DocumentQueryDto) {
    const businessId = this.tenantContext.getBusinessId();
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const skip = (page - 1) * limit;
    const q = query.q?.trim();
    const numericQ = q && /^\d+$/.test(q) ? Number(q) : null;

    const where: Prisma.DocumentWhereInput = {
      businessId,
      type: query.type || undefined,
      status: query.status || undefined,
      customerId: query.customerId || undefined,
      issueDate:
        query.from || query.to
          ? {
              gte: query.from ? new Date(query.from) : undefined,
              lte: query.to
                ? new Date(new Date(query.to).setHours(23, 59, 59, 999))
                : undefined,
            }
          : undefined,
      OR: q
        ? [
            { customerName: { contains: q, mode: 'insensitive' } },
            { customerDocNum: { contains: q } },
            { arcaAuth: { cae: { contains: q } } },
            ...(numericQ !== null ? [{ number: numericQ }] : []),
          ]
        : undefined,
    };

    const [data, total] = await Promise.all([
      this.prisma.document.findMany({
        where,
        skip,
        take: limit,
        orderBy: { issueDate: 'desc' },
        include: {
          arcaAuth: {
            select: {
              cae: true,
              caeExpirationDate: true,
              cbteTipo: true,
              cbteNro: true,
              environment: true,
              qrUrl: true,
              lastError: true,
            },
          },
          payments: true,
          user: { select: { id: true, fullName: true, username: true } },
          _count: { select: { items: true, adjustingDocs: true } },
        },
      }),
      this.prisma.document.count({ where }),
    ]);

    return {
      data,
      meta: { page, limit, total },
    };
  }

  async findOne(id: string) {
    const doc = await this.prisma.document.findUnique({
      where: { id },
      include: {
        items: true,
        payments: true,
        arcaAuth: true,
        customer: {
          select: {
            id: true,
            businessName: true,
            docType: true,
            docNumber: true,
            ivaCondition: true,
            fiscalAddress: true,
            currentBalance: true,
          },
        },
        user: { select: { id: true, fullName: true, username: true } },
        sourceDocument: {
          select: { id: true, type: true, pointOfSale: true, number: true },
        },
        relatedDocument: {
          select: { id: true, type: true, pointOfSale: true, number: true },
        },
        adjustingDocs: {
          select: {
            id: true,
            type: true,
            pointOfSale: true,
            number: true,
            status: true,
            totalAmount: true,
            issueDate: true,
          },
        },
      },
    });

    if (!doc) {
      throw new NotFoundException('Comprobante no encontrado.');
    }

    return doc;
  }

  async getPrintableData(id: string) {
    const [document, fiscalConfig] = await Promise.all([
      this.findOne(id),
      this.fiscalConfigService.getConfig(),
    ]);

    const [template, qrDataUrl] = await Promise.all([
      this.documentTemplatesService.findForDocumentType(
        document.type,
        document.businessId,
      ),
      document.arcaAuth?.qrUrl
        ? this.documentPdfService.generateQrDataUrl(document.arcaAuth.qrUrl)
        : Promise.resolve(null),
    ]);

    return {
      emitter: {
        cuit: fiscalConfig.cuit,
        businessName: fiscalConfig.businessName,
        tradeName: fiscalConfig.tradeName,
        ivaCondition: fiscalConfig.ivaCondition,
        grossIncomeNumber: fiscalConfig.grossIncomeNumber,
        activityStartDate: fiscalConfig.activityStartDate,
        fiscalAddress: fiscalConfig.fiscalAddress,
      },
      document,
      template,
      qrDataUrl,
    };
  }

  async generateA4Pdf(id: string) {
    const printable = await this.getPrintableData(id);
    return this.documentPdfService.renderA4Pdf(printable);
  }

  async generateThermalTicketPdf(id: string, widthMm: 58 | 80 = 80) {
    const printable = await this.getPrintableData(id);
    return this.documentPdfService.renderThermalTicketPdf(printable, widthMm);
  }
}

import { BadRequestException, Injectable } from '@nestjs/common';
import { DocumentTemplateKind, DocumentType } from '@prisma/client';
import { TenantContextService } from '../../common/tenant/tenant-context.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { UpdateDocumentTemplateDto } from './dto/document-template.dto.js';

export interface DocumentTemplateDefaults {
  kind: DocumentTemplateKind;
  customTitle: string | null;
  headerSubtitle: string | null;
  logoDataUrl: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  primaryColor: string;
  accentColor: string;
  showLogo: boolean;
  showTradeName: boolean;
  showSku: boolean;
  showUnitPrice: boolean;
  showIvaBreakdown: boolean;
  showPaymentMethods: boolean;
  showNotes: boolean;
  showCustomerAddress: boolean;
  showSignatureLine: boolean;
  validityDays: number | null;
  termsText: string | null;
  footerText: string | null;
  defaultFormat: string;
}

const DEFAULT_TEMPLATES: Record<DocumentTemplateKind, DocumentTemplateDefaults> =
  {
    FACTURA: {
      kind: DocumentTemplateKind.FACTURA,
      customTitle: null,
      headerSubtitle: 'Comprobante Electrónico Oficial',
      logoDataUrl: null,
      phone: null,
      email: null,
      website: null,
      primaryColor: '#18181b',
      accentColor: '#f59e0b',
      showLogo: true,
      showTradeName: true,
      showSku: true,
      showUnitPrice: true,
      showIvaBreakdown: true,
      showPaymentMethods: true,
      showNotes: true,
      showCustomerAddress: true,
      showSignatureLine: false,
      validityDays: null,
      termsText: null,
      footerText: '¡Gracias por su compra!',
      defaultFormat: 'A4',
    },
    REMITO: {
      kind: DocumentTemplateKind.REMITO,
      customTitle: 'REMITO DE ENTREGA',
      headerSubtitle: 'Documento no válido como factura',
      logoDataUrl: null,
      phone: null,
      email: null,
      website: null,
      primaryColor: '#1e293b',
      accentColor: '#0284c7',
      showLogo: true,
      showTradeName: true,
      showSku: true,
      showUnitPrice: true,
      showIvaBreakdown: false,
      showPaymentMethods: true,
      showNotes: true,
      showCustomerAddress: true,
      showSignatureLine: true,
      validityDays: null,
      termsText: 'Mercadería entregada en conformidad. Documento no fiscal.',
      footerText: 'Conserve este remito para cambios o reclamos.',
      defaultFormat: 'A4',
    },
    PRESUPUESTO: {
      kind: DocumentTemplateKind.PRESUPUESTO,
      customTitle: 'PRESUPUESTO',
      headerSubtitle: 'Cotización de materiales — Documento no fiscal',
      logoDataUrl: null,
      phone: null,
      email: null,
      website: null,
      primaryColor: '#0f172a',
      accentColor: '#16a34a',
      showLogo: true,
      showTradeName: true,
      showSku: true,
      showUnitPrice: true,
      showIvaBreakdown: false,
      showPaymentMethods: false,
      showNotes: true,
      showCustomerAddress: true,
      showSignatureLine: false,
      validityDays: 15,
      termsText:
        'Precios sujetos a modificación sin previo aviso. No reserva stock hasta confirmar la compra.',
      footerText: '¡Gracias por consultarnos!',
      defaultFormat: 'A4',
    },
  };

const ALL_KINDS: DocumentTemplateKind[] = [
  DocumentTemplateKind.FACTURA,
  DocumentTemplateKind.REMITO,
  DocumentTemplateKind.PRESUPUESTO,
];

@Injectable()
export class DocumentTemplatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantContext: TenantContextService,
  ) {}

  private getBusinessId(): string {
    return this.tenantContext.getBusinessId();
  }

  mapDocumentTypeToKind(type: DocumentType): DocumentTemplateKind {
    if (type === DocumentType.REMITO) {
      return DocumentTemplateKind.REMITO;
    }
    if (type === DocumentType.PRESUPUESTO) {
      return DocumentTemplateKind.PRESUPUESTO;
    }
    return DocumentTemplateKind.FACTURA;
  }

  parseKind(raw: string): DocumentTemplateKind {
    const upper = raw.trim().toUpperCase();
    if (
      upper === DocumentTemplateKind.FACTURA ||
      upper === DocumentTemplateKind.REMITO ||
      upper === DocumentTemplateKind.PRESUPUESTO
    ) {
      return upper;
    }
    throw new BadRequestException(
      `Tipo de plantilla inválido "${raw}". Debe ser FACTURA, REMITO o PRESUPUESTO.`,
    );
  }

  async findAll() {
    const businessId = this.getBusinessId();
    const existing = await this.prisma.documentTemplate.findMany({
      where: { businessId },
    });
    const existingMap = new Map(existing.map((t) => [t.kind, t]));

    const missingKinds = ALL_KINDS.filter((kind) => !existingMap.has(kind));
    if (missingKinds.length > 0) {
      await this.prisma.documentTemplate.createMany({
        data: missingKinds.map((kind) => ({
          ...DEFAULT_TEMPLATES[kind],
          businessId,
        })),
        skipDuplicates: true,
      });
      const refreshed = await this.prisma.documentTemplate.findMany({
        where: { businessId },
      });
      const map = new Map(refreshed.map((t) => [t.kind, t]));
      return ALL_KINDS.map((kind) => map.get(kind)!);
    }

    return ALL_KINDS.map((kind) => existingMap.get(kind)!);
  }

  async findByKind(
    kind: DocumentTemplateKind,
    businessIdOverride?: string | null,
  ) {
    const businessId = businessIdOverride || this.getBusinessId();
    const existing = await this.prisma.documentTemplate.findFirst({
      where: { businessId, kind },
    });
    if (existing) {
      return existing;
    }
    return this.prisma.documentTemplate.create({
      data: { ...DEFAULT_TEMPLATES[kind], businessId },
    });
  }

  async findForDocumentType(
    type: DocumentType,
    businessIdOverride?: string | null,
  ) {
    return this.findByKind(
      this.mapDocumentTypeToKind(type),
      businessIdOverride,
    );
  }

  async update(
    kind: DocumentTemplateKind,
    dto: UpdateDocumentTemplateDto,
    userId: string,
  ) {
    let normalizedLogo: string | null | undefined = undefined;
    if (dto.logoDataUrl !== undefined) {
      if (dto.logoDataUrl === null || dto.logoDataUrl.trim().length === 0) {
        normalizedLogo = null;
      } else {
        const compactLogo = dto.logoDataUrl.trim().replace(/\s+/g, '');
        if (
          !/^data:image\/(png|jpeg|jpg);base64,[A-Za-z0-9+/=]+$/i.test(
            compactLogo,
          )
        ) {
          throw new BadRequestException(
            'El logo debe ser una imagen PNG o JPG en formato base64 válido.',
          );
        }
        normalizedLogo = compactLogo;
      }
    }

    const existing = await this.findByKind(kind);

    const normalizeNullable = (v: string | null | undefined) => {
      if (v === undefined) return undefined;
      if (v === null) return null;
      const trimmed = v.trim();
      return trimmed.length > 0 ? trimmed : null;
    };

    const updated = await this.prisma.documentTemplate.update({
      where: { id: existing.id },
      data: {
        customTitle: normalizeNullable(dto.customTitle),
        headerSubtitle: normalizeNullable(dto.headerSubtitle),
        logoDataUrl: normalizedLogo,
        phone: normalizeNullable(dto.phone),
        email: normalizeNullable(dto.email),
        website: normalizeNullable(dto.website),
        primaryColor: dto.primaryColor,
        accentColor: dto.accentColor,
        showLogo: dto.showLogo,
        showTradeName: dto.showTradeName,
        showSku: dto.showSku,
        showUnitPrice: dto.showUnitPrice,
        showIvaBreakdown: dto.showIvaBreakdown,
        showPaymentMethods: dto.showPaymentMethods,
        showNotes: dto.showNotes,
        showCustomerAddress: dto.showCustomerAddress,
        showSignatureLine: dto.showSignatureLine,
        validityDays: dto.validityDays,
        termsText: normalizeNullable(dto.termsText),
        footerText: normalizeNullable(dto.footerText),
        defaultFormat: dto.defaultFormat,
      },
    });

    await this.auditService.log({
      userId,
      action: 'DOCUMENT_TEMPLATE_UPDATE',
      entity: 'DocumentTemplate',
      entityId: updated.id,
      oldData: { kind, primaryColor: existing.primaryColor },
      newData: { kind, primaryColor: updated.primaryColor },
    });

    return updated;
  }

  async reset(kind: DocumentTemplateKind, userId: string) {
    const existing = await this.findByKind(kind);
    const defaults = DEFAULT_TEMPLATES[kind];
    const updated = await this.prisma.documentTemplate.update({
      where: { id: existing.id },
      data: {
        customTitle: defaults.customTitle,
        headerSubtitle: defaults.headerSubtitle,
        logoDataUrl: defaults.logoDataUrl,
        phone: defaults.phone,
        email: defaults.email,
        website: defaults.website,
        primaryColor: defaults.primaryColor,
        accentColor: defaults.accentColor,
        showLogo: defaults.showLogo,
        showTradeName: defaults.showTradeName,
        showSku: defaults.showSku,
        showUnitPrice: defaults.showUnitPrice,
        showIvaBreakdown: defaults.showIvaBreakdown,
        showPaymentMethods: defaults.showPaymentMethods,
        showNotes: defaults.showNotes,
        showCustomerAddress: defaults.showCustomerAddress,
        showSignatureLine: defaults.showSignatureLine,
        validityDays: defaults.validityDays,
        termsText: defaults.termsText,
        footerText: defaults.footerText,
        defaultFormat: defaults.defaultFormat,
      },
    });

    await this.auditService.log({
      userId,
      action: 'DOCUMENT_TEMPLATE_RESET',
      entity: 'DocumentTemplate',
      entityId: updated.id,
      newData: { kind },
    });

    return updated;
  }
}

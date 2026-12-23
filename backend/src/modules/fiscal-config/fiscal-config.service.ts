import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ArcaEnvironment,
  EmitterIvaCondition,
  type FiscalConfig,
} from '@prisma/client';
import { createPrivateKey, X509Certificate } from 'node:crypto';
import forge from 'node-forge';
import { TenantContextService } from '../../common/tenant/tenant-context.service.js';
import {
  decryptSecretIfNeeded,
  encryptSecret,
} from '../../common/utils/crypto.util.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import {
  CreateFiscalProfileDto,
  GenerateCsrDto,
  UpdateFiscalConfigDto,
  UploadCertificatesDto,
} from './dto/fiscal-config.dto.js';

export type CertStorageType = 'DATABASE' | 'DISK' | 'NONE';

export interface PublicFiscalConfig {
  id: string;
  name: string;
  isActive: boolean;
  cuit: string;
  businessName: string;
  tradeName: string | null;
  ivaCondition: EmitterIvaCondition;
  grossIncomeNumber: string | null;
  activityStartDate: Date | null;
  fiscalAddress: string;
  pointOfSale: number;
  arcaEnvironment: ArcaEnvironment;
  allowNegativeStock: boolean;
  certSubject: string | null;
  certExpiresAt: Date | null;
  hasCertificate: boolean;
  hasPendingKey: boolean;
  certStorage: CertStorageType;
  createdAt?: Date;
  updatedAt?: Date;
}

@Injectable()
export class FiscalConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantContext: TenantContextService,
  ) {}

  private getOptionalBusinessId(): string | undefined {
    return this.tenantContext.getOptionalBusinessId();
  }

  toPublicConfig(config: FiscalConfig): PublicFiscalConfig {
    const hasDbCert = Boolean(config.certPem && config.encryptedKeyPem);
    const hasDiskCert = Boolean(config.certPath && config.keyPath);
    const certStorage: CertStorageType = hasDbCert
      ? 'DATABASE'
      : hasDiskCert
        ? 'DISK'
        : 'NONE';

    return {
      id: config.id,
      name: config.name,
      isActive: config.isActive,
      cuit: config.cuit,
      businessName: config.businessName,
      tradeName: config.tradeName,
      ivaCondition: config.ivaCondition,
      grossIncomeNumber: config.grossIncomeNumber,
      activityStartDate: config.activityStartDate,
      fiscalAddress: config.fiscalAddress,
      pointOfSale: config.pointOfSale,
      arcaEnvironment: config.arcaEnvironment,
      allowNegativeStock: config.allowNegativeStock,
      certSubject: config.certSubject,
      certExpiresAt: config.certExpiresAt,
      hasCertificate: hasDbCert || hasDiskCert,
      hasPendingKey: Boolean(config.pendingKeyEnc),
      certStorage,
      createdAt: config.createdAt,
      updatedAt: config.updatedAt,
    };
  }

  async findActiveRaw(): Promise<FiscalConfig | null> {
    const businessId = this.getOptionalBusinessId();
    const active = await this.prisma.fiscalConfig.findFirst({
      where: { isActive: true, ...(businessId ? { businessId } : {}) },
      orderBy: { updatedAt: 'desc' },
    });
    if (active) return active;

    return this.prisma.fiscalConfig.findFirst({
      where: businessId ? { businessId } : undefined,
      orderBy: { createdAt: 'asc' },
    });
  }

  async findProfileRawById(id: string): Promise<FiscalConfig> {
    const businessId = this.getOptionalBusinessId();
    const profile = await this.prisma.fiscalConfig.findFirst({
      where: businessId ? { id, businessId } : { id },
    });
    if (!profile) {
      throw new NotFoundException(`No se encontró el perfil AFIP (${id}).`);
    }
    return profile;
  }

  private async syncBusinessFiscalSummary(
    businessId: string | null | undefined,
    config: { cuit: string; fiscalAddress: string },
  ) {
    if (!businessId) return;
    await this.prisma.business
      .update({
        where: { id: businessId },
        data: {
          cuit: config.cuit.replace(/\D/g, '') || null,
          ...(config.fiscalAddress.trim()
            ? { address: config.fiscalAddress.trim() }
            : {}),
        },
      })
      .catch(() => {});
  }

  async getConfig(): Promise<PublicFiscalConfig> {
    const config = await this.findActiveRaw();

    if (!config) {
      return {
        id: 'default',
        name: 'Perfil Principal',
        isActive: true,
        cuit: '20111111112',
        businessName: 'Ferretería sin configurar',
        tradeName: null,
        ivaCondition: EmitterIvaCondition.RESPONSABLE_INSCRIPTO,
        grossIncomeNumber: null,
        activityStartDate: null,
        fiscalAddress: '',
        pointOfSale: 1,
        arcaEnvironment: ArcaEnvironment.MOCK,
        allowNegativeStock: false,
        certSubject: null,
        certExpiresAt: null,
        hasCertificate: false,
        hasPendingKey: false,
        certStorage: 'NONE',
      };
    }

    return this.toPublicConfig(config);
  }

  async listProfiles(): Promise<PublicFiscalConfig[]> {
    const businessId = this.getOptionalBusinessId();
    const profiles = await this.prisma.fiscalConfig.findMany({
      where: businessId ? { businessId } : undefined,
      orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
    });
    return profiles.map((p) => this.toPublicConfig(p));
  }

  async createProfile(
    dto: CreateFiscalProfileDto,
    userId: string,
  ): Promise<PublicFiscalConfig> {
    const businessId = this.getOptionalBusinessId();
    const existingCount = await this.prisma.fiscalConfig.count({
      where: businessId ? { businessId } : undefined,
    });
    const shouldActivate = Boolean(dto.isActive) || existingCount === 0;

    const created = await this.prisma.$transaction(async (tx) => {
      if (shouldActivate) {
        await tx.fiscalConfig.updateMany({
          where: { isActive: true, ...(businessId ? { businessId } : {}) },
          data: { isActive: false },
        });
      }

      return tx.fiscalConfig.create({
        data: {
          businessId: businessId ?? null,
          name: dto.name.trim(),
          isActive: shouldActivate,
          cuit: dto.cuit.replace(/\D/g, ''),
          businessName: dto.businessName.trim(),
          tradeName: dto.tradeName?.trim() || null,
          ivaCondition: dto.ivaCondition,
          grossIncomeNumber: dto.grossIncomeNumber?.trim() || null,
          activityStartDate: dto.activityStartDate
            ? new Date(dto.activityStartDate)
            : null,
          fiscalAddress: dto.fiscalAddress.trim(),
          pointOfSale: dto.pointOfSale,
          arcaEnvironment: dto.arcaEnvironment,
          allowNegativeStock: dto.allowNegativeStock ?? false,
        },
      });
    });

    if (created.isActive) {
      await this.syncBusinessFiscalSummary(created.businessId, created);
    }

    await this.auditService.log({
      userId,
      action: 'FISCAL_PROFILE_CREATE',
      entity: 'FiscalConfig',
      entityId: created.id,
      newData: this.toPublicConfig(created),
    });

    return this.toPublicConfig(created);
  }

  async updateProfile(
    id: string,
    dto: UpdateFiscalConfigDto,
    userId: string,
  ): Promise<PublicFiscalConfig> {
    const previous = await this.findProfileRawById(id);
    const businessId = previous.businessId ?? this.getOptionalBusinessId();

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.isActive === true) {
        await tx.fiscalConfig.updateMany({
          where: {
            isActive: true,
            id: { not: id },
            ...(businessId ? { businessId } : {}),
          },
          data: { isActive: false },
        });
      }

      return tx.fiscalConfig.update({
        where: { id },
        data: {
          businessId: previous.businessId ?? businessId ?? null,
          name: dto.name !== undefined ? dto.name.trim() : undefined,
          isActive: dto.isActive === true ? true : undefined,
          cuit: dto.cuit !== undefined ? dto.cuit.replace(/\D/g, '') : undefined,
          businessName:
            dto.businessName !== undefined
              ? dto.businessName.trim()
              : undefined,
          tradeName:
            dto.tradeName !== undefined
              ? dto.tradeName.trim() || null
              : undefined,
          ivaCondition: dto.ivaCondition,
          grossIncomeNumber:
            dto.grossIncomeNumber !== undefined
              ? dto.grossIncomeNumber.trim() || null
              : undefined,
          activityStartDate: dto.activityStartDate
            ? new Date(dto.activityStartDate)
            : undefined,
          fiscalAddress:
            dto.fiscalAddress !== undefined
              ? dto.fiscalAddress.trim()
              : undefined,
          pointOfSale: dto.pointOfSale,
          arcaEnvironment: dto.arcaEnvironment,
          allowNegativeStock: dto.allowNegativeStock,
        },
      });
    });

    if (updated.isActive) {
      await this.syncBusinessFiscalSummary(updated.businessId, updated);
    }

    await this.auditService.log({
      userId,
      action: 'FISCAL_CONFIG_UPDATE',
      entity: 'FiscalConfig',
      entityId: updated.id,
      oldData: this.toPublicConfig(previous),
      newData: this.toPublicConfig(updated),
    });

    return this.toPublicConfig(updated);
  }

  async updateConfig(
    dto: UpdateFiscalConfigDto,
    userId: string,
  ): Promise<PublicFiscalConfig> {
    const active = await this.findActiveRaw();
    if (active) {
      return this.updateProfile(active.id, dto, userId);
    }

    const businessId = this.getOptionalBusinessId();
    const created = await this.prisma.fiscalConfig.create({
      data: {
        businessId: businessId ?? null,
        name: dto.name?.trim() || 'Perfil Principal',
        isActive: true,
        cuit: dto.cuit?.replace(/\D/g, '') ?? '20111111112',
        businessName: dto.businessName?.trim() ?? 'Comercio',
        tradeName: dto.tradeName?.trim() || null,
        ivaCondition:
          dto.ivaCondition ?? EmitterIvaCondition.MONOTRIBUTISTA,
        grossIncomeNumber: dto.grossIncomeNumber?.trim() || null,
        activityStartDate: dto.activityStartDate
          ? new Date(dto.activityStartDate)
          : null,
        fiscalAddress: dto.fiscalAddress?.trim() ?? '',
        pointOfSale: dto.pointOfSale ?? 1,
        arcaEnvironment: dto.arcaEnvironment ?? ArcaEnvironment.MOCK,
        allowNegativeStock: dto.allowNegativeStock ?? false,
      },
    });

    await this.syncBusinessFiscalSummary(created.businessId, created);

    await this.auditService.log({
      userId,
      action: 'FISCAL_CONFIG_UPDATE',
      entity: 'FiscalConfig',
      entityId: created.id,
      newData: this.toPublicConfig(created),
    });

    return this.toPublicConfig(created);
  }

  async activateProfile(
    id: string,
    userId: string,
  ): Promise<PublicFiscalConfig> {
    const target = await this.findProfileRawById(id);
    const businessId = target.businessId ?? this.getOptionalBusinessId();

    const activated = await this.prisma.$transaction(async (tx) => {
      await tx.fiscalConfig.updateMany({
        where: {
          isActive: true,
          id: { not: id },
          ...(businessId ? { businessId } : {}),
        },
        data: { isActive: false },
      });

      return tx.fiscalConfig.update({
        where: { id },
        data: { isActive: true },
      });
    });

    await this.syncBusinessFiscalSummary(activated.businessId, activated);

    await this.auditService.log({
      userId,
      action: 'FISCAL_PROFILE_ACTIVATE',
      entity: 'FiscalConfig',
      entityId: activated.id,
      newData: {
        name: activated.name,
        cuit: activated.cuit,
        pointOfSale: activated.pointOfSale,
        arcaEnvironment: activated.arcaEnvironment,
      },
    });

    return this.toPublicConfig(activated);
  }

  async deleteProfile(id: string, userId: string): Promise<{ deleted: true }> {
    const profile = await this.findProfileRawById(id);

    if (profile.isActive) {
      throw new BadRequestException(
        'No podés eliminar el perfil AFIP activo. Activá otro perfil primero.',
      );
    }

    const total = await this.prisma.fiscalConfig.count({
      where: profile.businessId ? { businessId: profile.businessId } : undefined,
    });
    if (total <= 1) {
      throw new BadRequestException(
        'Debe existir al menos un perfil fiscal en el sistema.',
      );
    }

    await this.prisma.fiscalConfig.delete({ where: { id } });

    await this.auditService.log({
      userId,
      action: 'FISCAL_PROFILE_DELETE',
      entity: 'FiscalConfig',
      entityId: id,
      oldData: this.toPublicConfig(profile),
    });

    return { deleted: true };
  }

  async uploadCertificatesForProfile(
    profileId: string,
    dto: UploadCertificatesDto,
    userId: string,
  ): Promise<PublicFiscalConfig> {
    const profile = await this.findProfileRawById(profileId);
    const certPem = dto.certPem?.trim();
    let keyPem = dto.keyPem?.trim();

    if (!certPem) {
      throw new BadRequestException(
        'Debés proporcionar el certificado digital X.509 (.crt / .pem).',
      );
    }

    if (!keyPem && profile.pendingKeyEnc) {
      keyPem = decryptSecretIfNeeded(profile.pendingKeyEnc);
    }

    if (!keyPem) {
      throw new BadRequestException(
        'Debés proporcionar la clave privada (.key) o generar primero un par clave + CSR para este perfil.',
      );
    }

    let x509: X509Certificate;
    try {
      x509 = new X509Certificate(certPem);
    } catch {
      throw new BadRequestException(
        'El archivo de certificado (.crt) no es un X.509 PEM válido.',
      );
    }

    try {
      const privateKey = createPrivateKey(keyPem);
      if (!x509.checkPrivateKey(privateKey)) {
        throw new BadRequestException(
          'La clave privada (.key) no corresponde al certificado (.crt) ingresado.',
        );
      }
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException(
        'El archivo de clave privada (.key) no es un formato PEM válido.',
      );
    }

    const encryptedKeyPem = encryptSecret(keyPem);
    const certExpiresAt = new Date(x509.validTo);
    const certSubject = x509.subject.replace(/\n/g, ', ');

    const updated = await this.prisma.fiscalConfig.update({
      where: { id: profile.id },
      data: {
        certPem: `${certPem}\n`,
        encryptedKeyPem,
        pendingKeyEnc: null,
        certSubject,
        certExpiresAt,
      },
    });

    // Invalida tokens WSAA cacheados del CUIT para forzar re-autenticación con el nuevo cert
    await this.prisma.arcaAuthToken.deleteMany({
      where: { cuit: updated.cuit.replace(/\D/g, '') },
    });

    await this.auditService.log({
      userId,
      action: 'ARCA_CERTIFICATES_UPLOAD',
      entity: 'FiscalConfig',
      entityId: updated.id,
      newData: {
        profileName: updated.name,
        certSubject,
        certExpiresAt,
        storage: 'DATABASE',
      },
    });

    return this.toPublicConfig(updated);
  }

  async uploadCertificates(
    dto: UploadCertificatesDto,
    userId: string,
  ): Promise<PublicFiscalConfig> {
    const active = await this.findActiveRaw();
    if (!active) {
      const created = await this.prisma.fiscalConfig.create({
        data: {
          id: 'default',
          name: 'Perfil Principal',
          isActive: true,
          cuit: '20111111112',
          businessName: 'Ferretería Demo',
          fiscalAddress: '',
        },
      });
      return this.uploadCertificatesForProfile(created.id, dto, userId);
    }
    return this.uploadCertificatesForProfile(active.id, dto, userId);
  }

  async generateCsrForProfile(
    profileId: string,
    dto: GenerateCsrDto,
    userId: string,
  ): Promise<{
    csrPem: string;
    privateKeyPem: string;
    subject: string;
    filename: string;
    profile: PublicFiscalConfig;
  }> {
    const profile = await this.findProfileRawById(profileId);
    const cuit = profile.cuit.replace(/\D/g, '');
    if (!/^\d{11}$/.test(cuit)) {
      throw new BadRequestException(
        'El perfil debe tener un CUIT válido de 11 dígitos antes de generar un CSR.',
      );
    }

    const commonName =
      dto.commonName?.trim() ||
      `ferreteria-${profile.arcaEnvironment.toLowerCase()}-pv${profile.pointOfSale}`;
    const organizationName =
      dto.organizationName?.trim() || profile.businessName;

    const keys = forge.pki.rsa.generateKeyPair({ bits: 2048 });
    const csr = forge.pki.createCertificationRequest();
    csr.publicKey = keys.publicKey;
    csr.setSubject([
      { name: 'countryName', value: 'AR' },
      { name: 'organizationName', value: organizationName },
      { name: 'commonName', value: commonName },
      { type: '2.5.4.5', value: `CUIT ${cuit}` },
    ]);
    csr.sign(keys.privateKey, forge.md.sha256.create());

    const csrPem = forge.pki.certificationRequestToPem(csr);
    const privateKeyPem = forge.pki.privateKeyToPem(keys.privateKey);
    const pendingKeyEnc = encryptSecret(privateKeyPem);

    const updated = await this.prisma.fiscalConfig.update({
      where: { id: profile.id },
      data: { pendingKeyEnc },
    });

    const subject = `C=AR, O=${organizationName}, CN=${commonName}, serialNumber=CUIT ${cuit}`;

    await this.auditService.log({
      userId,
      action: 'ARCA_CSR_GENERATED',
      entity: 'FiscalConfig',
      entityId: profile.id,
      newData: { profileName: profile.name, subject },
    });

    return {
      csrPem,
      privateKeyPem,
      subject,
      filename: `arca_${cuit}_${profile.arcaEnvironment.toLowerCase()}.csr`,
      profile: this.toPublicConfig(updated),
    };
  }
}

import { BadRequestException, Injectable } from '@nestjs/common';
import { ArcaEnvironment, EmitterIvaCondition } from '@prisma/client';
import { createPrivateKey, X509Certificate } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { encryptSecret } from '../../common/utils/crypto.util.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import {
  UpdateFiscalConfigDto,
  UploadCertificatesDto,
} from './dto/fiscal-config.dto.js';

@Injectable()
export class FiscalConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getConfig() {
    const config = await this.prisma.fiscalConfig.findUnique({
      where: { id: 'default' },
    });

    if (!config) {
      return {
        id: 'default',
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
      };
    }

    const { certPath, keyPath, ...safeConfig } = config;
    return {
      ...safeConfig,
      hasCertificate: Boolean(certPath && keyPath),
    };
  }

  async updateConfig(dto: UpdateFiscalConfigDto, userId: string) {
    const previous = await this.prisma.fiscalConfig.findUnique({
      where: { id: 'default' },
    });

    const updated = await this.prisma.fiscalConfig.upsert({
      where: { id: 'default' },
      update: {
        cuit: dto.cuit,
        businessName: dto.businessName?.trim(),
        tradeName:
          dto.tradeName !== undefined ? dto.tradeName.trim() || null : undefined,
        ivaCondition: dto.ivaCondition,
        grossIncomeNumber:
          dto.grossIncomeNumber !== undefined
            ? dto.grossIncomeNumber.trim() || null
            : undefined,
        activityStartDate: dto.activityStartDate
          ? new Date(dto.activityStartDate)
          : undefined,
        fiscalAddress: dto.fiscalAddress?.trim(),
        pointOfSale: dto.pointOfSale,
        arcaEnvironment: dto.arcaEnvironment,
        allowNegativeStock: dto.allowNegativeStock,
      },
      create: {
        id: 'default',
        cuit: dto.cuit ?? '20111111112',
        businessName: dto.businessName?.trim() ?? 'Ferretería Demo',
        tradeName: dto.tradeName?.trim() || null,
        ivaCondition:
          dto.ivaCondition ?? EmitterIvaCondition.RESPONSABLE_INSCRIPTO,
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

    await this.auditService.log({
      userId,
      action: 'FISCAL_CONFIG_UPDATE',
      entity: 'FiscalConfig',
      entityId: 'default',
      oldData: previous,
      newData: updated,
    });

    const { certPath, keyPath, ...safeConfig } = updated;
    return {
      ...safeConfig,
      hasCertificate: Boolean(certPath && keyPath),
    };
  }

  async uploadCertificates(dto: UploadCertificatesDto, userId: string) {
    const certPem = dto.certPem?.trim();
    const keyPem = dto.keyPem?.trim();

    if (!certPem || !keyPem) {
      throw new BadRequestException(
        'Debés proporcionar tanto el certificado (.crt) como la clave privada (.key).',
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

    const certsDir = resolve(process.cwd(), 'certs');
    await mkdir(certsDir, { recursive: true });
    const certPath = join(certsDir, 'arca.crt');
    const keyPath = join(certsDir, 'arca.key.enc');

    const encryptedKey = encryptSecret(keyPem);
    await writeFile(certPath, `${certPem}\n`, { encoding: 'utf8', mode: 0o600 });
    await writeFile(keyPath, `${encryptedKey}\n`, {
      encoding: 'utf8',
      mode: 0o600,
    });

    const certExpiresAt = new Date(x509.validTo);
    const certSubject = x509.subject.replace(/\n/g, ', ');

    const updated = await this.prisma.fiscalConfig.upsert({
      where: { id: 'default' },
      update: {
        certPath,
        keyPath,
        certSubject,
        certExpiresAt,
      },
      create: {
        id: 'default',
        cuit: '20111111112',
        businessName: 'Ferretería Demo',
        fiscalAddress: '',
        certPath,
        keyPath,
        certSubject,
        certExpiresAt,
      },
    });

    await this.auditService.log({
      userId,
      action: 'ARCA_CERTIFICATES_UPLOAD',
      entity: 'FiscalConfig',
      entityId: 'default',
      newData: { certSubject, certExpiresAt },
    });

    const { certPath: _c, keyPath: _k, ...safeConfig } = updated;
    return {
      ...safeConfig,
      hasCertificate: true,
    };
  }
}

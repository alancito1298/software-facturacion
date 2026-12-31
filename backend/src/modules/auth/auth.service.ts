import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ArcaEnvironment,
  DocIdentityType,
  DocumentTemplateKind,
  DocumentType,
  IvaCondition,
  UserRole,
} from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
  ) {}

  async login(dto: LoginDto, ipAddress?: string) {
    const identifier = dto.identifier.trim().toLowerCase();
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: identifier }, { username: identifier }],
      },
      include: {
        business: { select: { id: true, code: true, name: true } },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Credenciales inválidas.');
    }

    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException('Credenciales inválidas.');
    }

    const tokens = await this.issueTokenPair(user);

    await this.auditService.log({
      userId: user.id,
      action: 'AUTH_LOGIN',
      entity: 'User',
      entityId: user.id,
      ipAddress,
    });

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        fullName: user.fullName,
        role: user.role,
        businessId: user.businessId,
        business: user.business,
      },
    };
  }

  async register(dto: RegisterDto, ipAddress?: string) {
    const email = dto.email.trim().toLowerCase();
    const username = dto.username.trim().toLowerCase();
    const fullName = dto.fullName.trim();
    const businessName = dto.businessName.trim();
    const tradeName = dto.tradeName?.trim() || businessName;
    const fiscalAddress = dto.fiscalAddress.trim();
    const cuit = dto.cuit.replace(/\D/g, '');
    const pointOfSale = dto.pointOfSale ?? 1;

    if (cuit.length !== 11) {
      throw new BadRequestException(
        'El CUIT debe tener exactamente 11 dígitos numéricos.',
      );
    }

    const existingUser = await this.prisma.user.findFirst({
      where: {
        OR: [{ email }, { username }],
      },
      select: { email: true, username: true },
    });

    if (existingUser) {
      if (existingUser.email === email) {
        throw new ConflictException(
          'Ya existe una cuenta registrada con ese email.',
        );
      }
      throw new ConflictException(
        'Ese nombre de usuario ya está en uso. Elegí otro.',
      );
    }

    let normalizedLogo: string | null = null;
    if (dto.logoDataUrl?.trim()) {
      const cleaned = dto.logoDataUrl.trim().replace(/\s+/g, '');
      if (
        !/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(
          cleaned,
        )
      ) {
        throw new BadRequestException(
          'El logo debe ser una imagen válida en formato PNG, JPG o WebP.',
        );
      }
      normalizedLogo = cleaned;
    }

    const baseSlug =
      tradeName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 16)
        .toUpperCase() || 'COMERCIO';

    let businessCode = baseSlug;
    let suffix = 2;
    while (
      await this.prisma.business.findUnique({
        where: { code: businessCode },
        select: { id: true },
      })
    ) {
      businessCode = `${baseSlug.slice(0, 13)}-${suffix}`;
      suffix += 1;
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const primaryColor = dto.primaryColor || '#18181b';
    const accentColor = dto.accentColor || '#f59e0b';
    const defaultFormat = dto.defaultFormat ?? 'TICKET_80';
    const arcaEnvironment = dto.arcaEnvironment ?? ArcaEnvironment.MOCK;
    const footerText =
      dto.footerText?.trim() || '¡Gracias por su compra!';
    const phone = dto.phone?.trim() || null;
    const website = dto.website?.trim() || null;
    const grossIncomeNumber = dto.grossIncomeNumber?.trim() || null;
    const activityStartDate = dto.activityStartDate
      ? new Date(dto.activityStartDate)
      : null;

    const uniqueCategories = Array.from(
      new Set(
        (dto.initialCategories ?? [])
          .map((c) => c.trim())
          .filter((c) => c.length > 0)
          .map((c) => c.slice(0, 80)),
      ),
    );

    const { user, business } = await this.prisma.$transaction(async (tx) => {
      const createdBusiness = await tx.business.create({
        data: {
          code: businessCode,
          name: tradeName,
          cuit,
          address: fiscalAddress,
          phone,
          isActive: true,
        },
        select: { id: true, code: true, name: true },
      });

      await tx.warehouse.create({
        data: {
          businessId: createdBusiness.id,
          code: 'MAIN',
          name: 'Depósito Principal',
          isDefault: true,
          isActive: true,
        },
      });

      await tx.customer.create({
        data: {
          businessId: createdBusiness.id,
          businessName: 'Consumidor Final',
          docType: DocIdentityType.SIN_IDENTIFICAR,
          docNumber: null,
          ivaCondition: IvaCondition.CONSUMIDOR_FINAL,
          isGenericFinal: true,
        },
      });

      await tx.fiscalConfig.create({
        data: {
          businessId: createdBusiness.id,
          name: `Perfil Principal - ${tradeName}`,
          isActive: true,
          cuit,
          businessName,
          tradeName,
          ivaCondition: dto.ivaCondition,
          grossIncomeNumber,
          activityStartDate,
          fiscalAddress,
          pointOfSale,
          arcaEnvironment,
          allowNegativeStock: Boolean(dto.allowNegativeStock),
        },
      });

      await tx.documentSequence.createMany({
        data: [
          DocumentType.REMITO,
          DocumentType.PRESUPUESTO,
          DocumentType.NOTA_CREDITO_INTERNA,
          DocumentType.NOTA_DEBITO_INTERNA,
        ].map((type) => ({
          businessId: createdBusiness.id,
          pointOfSale,
          type,
          lastNumber: 0,
        })),
      });

      await tx.documentTemplate.createMany({
        data: [
          {
            businessId: createdBusiness.id,
            kind: DocumentTemplateKind.FACTURA,
            headerSubtitle: 'Comprobante Electrónico Oficial',
            logoDataUrl: normalizedLogo,
            phone,
            email,
            website,
            primaryColor,
            accentColor,
            showLogo: true,
            footerText,
            defaultFormat,
          },
          {
            businessId: createdBusiness.id,
            kind: DocumentTemplateKind.REMITO,
            customTitle: 'REMITO DE ENTREGA',
            headerSubtitle: 'Documento no válido como factura',
            logoDataUrl: normalizedLogo,
            phone,
            email,
            website,
            primaryColor,
            accentColor,
            showLogo: true,
            showIvaBreakdown: false,
            showSignatureLine: true,
            termsText:
              'Mercadería entregada en conformidad. Documento no fiscal.',
            footerText,
            defaultFormat,
          },
          {
            businessId: createdBusiness.id,
            kind: DocumentTemplateKind.PRESUPUESTO,
            customTitle: 'PRESUPUESTO',
            headerSubtitle: 'Cotización — Documento no fiscal',
            logoDataUrl: normalizedLogo,
            phone,
            email,
            website,
            primaryColor,
            accentColor,
            showLogo: true,
            showIvaBreakdown: false,
            showPaymentMethods: false,
            validityDays: 15,
            termsText:
              'Precios sujetos a modificación sin previo aviso.',
            footerText,
            defaultFormat,
          },
        ],
      });

      if (uniqueCategories.length > 0) {
        await tx.category.createMany({
          data: uniqueCategories.map((name) => ({
            businessId: createdBusiness.id,
            name,
          })),
          skipDuplicates: true,
        });
      }

      const createdUser = await tx.user.create({
        data: {
          email,
          username,
          fullName,
          passwordHash,
          role: UserRole.VENDEDOR,
          businessId: createdBusiness.id,
          isActive: true,
        },
        select: {
          id: true,
          email: true,
          username: true,
          fullName: true,
          role: true,
          businessId: true,
        },
      });

      return { user: createdUser, business: createdBusiness };
    });

    const tokens = await this.issueTokenPair(user);

    await this.auditService.log({
      userId: user.id,
      action: 'AUTH_REGISTER',
      entity: 'Business',
      entityId: business.id,
      newData: {
        userId: user.id,
        username: user.username,
        email: user.email,
        businessCode: business.code,
        businessName: business.name,
      },
      ipAddress,
    });

    return {
      ...tokens,
      user: {
        ...user,
        business,
      },
    };
  }

  async refresh(refreshToken: string) {
    const tokenHash = this.hashToken(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            business: { select: { id: true, code: true, name: true } },
          },
        },
      },
    });

    if (
      !stored ||
      stored.revokedAt ||
      stored.expiresAt < new Date() ||
      !stored.user.isActive
    ) {
      throw new UnauthorizedException('Refresh token inválido o expirado.');
    }

    // Rotación: revocar el refresh token usado antes de emitir uno nuevo
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await this.issueTokenPair(stored.user);

    return {
      ...tokens,
      user: {
        id: stored.user.id,
        email: stored.user.email,
        username: stored.user.username,
        fullName: stored.user.fullName,
        role: stored.user.role,
        businessId: stored.user.businessId,
        business: stored.user.business,
      },
    };
  }

  async logout(refreshToken: string, user: AuthenticatedUser) {
    const tokenHash = this.hashToken(refreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    return { success: true };
  }

  private async issueTokenPair(user: {
    id: string;
    email: string;
    username: string;
    role: string;
  }) {
    const accessSecret =
      this.configService.get<string>('JWT_ACCESS_SECRET') ??
      'dev-access-secret-ferreteria-change-in-prod-32';
    const accessExpiresIn =
      this.configService.get<string>('JWT_ACCESS_EXPIRES_IN') ?? '15m';

    const accessToken = await this.jwtService.signAsync(
      {
        sub: user.id,
        email: user.email,
        username: user.username,
        role: user.role,
      },
      {
        secret: accessSecret,
        expiresIn: accessExpiresIn as never,
      },
    );

    const rawRefreshToken = randomBytes(48).toString('base64url');
    const tokenHash = this.hashToken(rawRefreshToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
    };
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}

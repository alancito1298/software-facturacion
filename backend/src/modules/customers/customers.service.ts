import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DocIdentityType, Prisma, UserRole } from '@prisma/client';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { TenantContextService } from '../../common/tenant/tenant-context.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { isValidCuit } from '../arca/mappers/arca-fiscal.mapper.js';
import { AuditService } from '../audit/audit.service.js';
import {
  CreateCustomerDto,
  CustomerQueryDto,
  UpdateCustomerDto,
} from './dto/customer.dto.js';

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantContext: TenantContextService,
  ) {}

  async findAll(query: CustomerQueryDto) {
    const businessId = this.tenantContext.getBusinessId();
    const includeAll =
      Boolean(query.allBusinesses) && this.tenantContext.isAdmin();
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const skip = (page - 1) * limit;
    const q = query.q?.trim();

    const where: Prisma.CustomerWhereInput = {
      ...(includeAll ? {} : { businessId }),
      isActive: true,
      currentBalance: query.withDebt ? { gt: 0 } : undefined,
      OR: q
        ? [
            { businessName: { contains: q, mode: 'insensitive' } },
            { docNumber: { contains: q.replace(/\D/g, '') || q } },
            { email: { contains: q, mode: 'insensitive' } },
          ]
        : undefined,
    };

    const [data, total] = await Promise.all([
      this.prisma.customer.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ isGenericFinal: 'desc' }, { businessName: 'asc' }],
        include: {
          business: { select: { id: true, code: true, name: true } },
        },
      }),
      this.prisma.customer.count({ where }),
    ]);

    return {
      data,
      meta: { page, limit, total },
    };
  }

  async findOne(id: string) {
    const businessId = this.tenantContext.getBusinessId();
    const isAdmin = this.tenantContext.isAdmin();
    const customer = await this.prisma.customer.findFirst({
      where: isAdmin ? { id } : { id, businessId },
      include: {
        business: { select: { id: true, code: true, name: true } },
        _count: {
          select: { documents: true, payments: true },
        },
      },
    });
    if (!customer) {
      throw new NotFoundException('Cliente no encontrado.');
    }
    return customer;
  }

  async create(dto: CreateCustomerDto, actor: AuthenticatedUser) {
    const businessId = this.tenantContext.getBusinessId();
    if (
      dto.creditLimit !== undefined &&
      dto.creditLimit !== null &&
      actor.role !== UserRole.ADMIN
    ) {
      throw new ForbiddenException(
        'Solo un ADMIN puede asignar límite de crédito.',
      );
    }

    const normalizedDoc = this.normalizeAndValidateDoc(
      dto.docType,
      dto.docNumber,
    );

    const created = await this.prisma.customer.create({
      data: {
        businessId,
        businessName: dto.businessName.trim(),
        docType: dto.docType,
        docNumber: normalizedDoc,
        ivaCondition: dto.ivaCondition,
        fiscalAddress: dto.fiscalAddress?.trim() || null,
        email: dto.email?.trim().toLowerCase() || null,
        phone: dto.phone?.trim() || null,
        creditLimit: dto.creditLimit ?? null,
      },
    });

    await this.auditService.log({
      userId: actor.id,
      action: 'CUSTOMER_CREATE',
      entity: 'Customer',
      entityId: created.id,
      newData: created,
    });

    return created;
  }

  async update(id: string, dto: UpdateCustomerDto, actor: AuthenticatedUser) {
    const existing = await this.findOne(id);

    if (dto.creditLimit !== undefined && actor.role !== UserRole.ADMIN) {
      throw new ForbiddenException(
        'Solo un ADMIN puede modificar el límite de crédito.',
      );
    }

    const nextDocType = dto.docType ?? existing.docType;
    const nextDocNumber =
      dto.docNumber !== undefined
        ? this.normalizeAndValidateDoc(nextDocType, dto.docNumber)
        : existing.docNumber;

    const updated = await this.prisma.customer.update({
      where: { id },
      data: {
        businessName: dto.businessName?.trim(),
        docType: dto.docType,
        docNumber: dto.docNumber !== undefined ? nextDocNumber : undefined,
        ivaCondition: dto.ivaCondition,
        fiscalAddress:
          dto.fiscalAddress !== undefined
            ? dto.fiscalAddress.trim() || null
            : undefined,
        email:
          dto.email !== undefined
            ? dto.email.trim().toLowerCase() || null
            : undefined,
        phone: dto.phone !== undefined ? dto.phone.trim() || null : undefined,
        creditLimit: dto.creditLimit !== undefined ? dto.creditLimit : undefined,
        isActive: dto.isActive,
      },
    });

    await this.auditService.log({
      userId: actor.id,
      action: 'CUSTOMER_UPDATE',
      entity: 'Customer',
      entityId: id,
      oldData: {
        businessName: existing.businessName,
        creditLimit: existing.creditLimit,
      },
      newData: {
        businessName: updated.businessName,
        creditLimit: updated.creditLimit,
      },
    });

    return updated;
  }

  private normalizeAndValidateDoc(
    docType: DocIdentityType,
    rawNumber?: string | null,
  ): string | null {
    if (docType === DocIdentityType.SIN_IDENTIFICAR) {
      return null;
    }

    const digits = (rawNumber ?? '').replace(/\D/g, '');
    if (!digits) {
      throw new BadRequestException(
        `Debés ingresar el número de ${docType} del cliente.`,
      );
    }

    if (
      (docType === DocIdentityType.CUIT || docType === DocIdentityType.CUIL) &&
      !isValidCuit(digits)
    ) {
      throw new BadRequestException(
        'El CUIT/CUIL ingresado no es válido (verificá los 11 dígitos).',
      );
    }

    if (docType === DocIdentityType.DNI && (digits.length < 7 || digits.length > 8)) {
      throw new BadRequestException('El DNI debe tener 7 u 8 dígitos.');
    }

    return digits;
  }
}

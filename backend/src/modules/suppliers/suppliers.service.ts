import { Injectable, NotFoundException } from '@nestjs/common';
import { TenantContextService } from '../../common/tenant/tenant-context.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CreateSupplierDto, UpdateSupplierDto } from './dto/supplier.dto.js';

@Injectable()
export class SuppliersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tenantContext: TenantContextService,
  ) {}

  findAll(search?: string) {
    const businessId = this.tenantContext.getBusinessId();
    return this.prisma.supplier.findMany({
      where: {
        businessId,
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { cuit: { contains: search } },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { products: true } },
      },
    });
  }

  async findOne(id: string) {
    const businessId = this.tenantContext.getBusinessId();
    const supplier = await this.prisma.supplier.findFirst({
      where: { id, businessId },
      include: {
        products: {
          include: {
            product: {
              select: { id: true, sku: true, name: true, salePrice: true },
            },
          },
        },
      },
    });
    if (!supplier) {
      throw new NotFoundException('Proveedor no encontrado.');
    }
    return supplier;
  }

  async create(dto: CreateSupplierDto, userId: string) {
    const businessId = this.tenantContext.getBusinessId();
    const created = await this.prisma.supplier.create({
      data: {
        businessId,
        name: dto.name.trim(),
        cuit: dto.cuit?.trim() || null,
        phone: dto.phone?.trim() || null,
        email: dto.email?.trim().toLowerCase() || null,
        address: dto.address?.trim() || null,
        notes: dto.notes?.trim() || null,
      },
    });

    await this.auditService.log({
      userId,
      action: 'SUPPLIER_CREATE',
      entity: 'Supplier',
      entityId: created.id,
      newData: created,
    });

    return created;
  }

  async update(id: string, dto: UpdateSupplierDto, userId: string) {
    const existing = await this.findOne(id);
    const updated = await this.prisma.supplier.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        cuit: dto.cuit !== undefined ? dto.cuit.trim() || null : undefined,
        phone: dto.phone !== undefined ? dto.phone.trim() || null : undefined,
        email:
          dto.email !== undefined
            ? dto.email.trim().toLowerCase() || null
            : undefined,
        address:
          dto.address !== undefined ? dto.address.trim() || null : undefined,
        notes: dto.notes !== undefined ? dto.notes.trim() || null : undefined,
        isActive: dto.isActive,
      },
    });

    await this.auditService.log({
      userId,
      action: 'SUPPLIER_UPDATE',
      entity: 'Supplier',
      entityId: id,
      oldData: { name: existing.name, cuit: existing.cuit },
      newData: { name: updated.name, cuit: updated.cuit },
    });

    return updated;
  }
}

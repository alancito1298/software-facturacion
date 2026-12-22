import { Injectable, NotFoundException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';

const USER_PUBLIC_SELECT = {
  id: true,
  email: true,
  username: true,
  fullName: true,
  role: true,
  businessId: true,
  business: {
    select: { id: true, code: true, name: true },
  },
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  findAll(businessId?: string) {
    return this.prisma.user.findMany({
      where: businessId ? { businessId } : undefined,
      select: USER_PUBLIC_SELECT,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: USER_PUBLIC_SELECT,
    });
    if (!user) {
      throw new NotFoundException('Usuario no encontrado.');
    }
    return user;
  }

  async create(dto: CreateUserDto, actorId: string) {
    const role = dto.role ?? UserRole.VENDEDOR;
    let businessId = dto.businessId ?? null;

    if (role === UserRole.VENDEDOR && !businessId) {
      const firstBiz = await this.prisma.business.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      });
      businessId = firstBiz?.id ?? null;
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const created = await this.prisma.user.create({
      data: {
        email: dto.email.trim().toLowerCase(),
        username: dto.username.trim().toLowerCase(),
        fullName: dto.fullName.trim(),
        passwordHash,
        role,
        businessId,
      },
      select: USER_PUBLIC_SELECT,
    });

    await this.auditService.log({
      userId: actorId,
      action: 'USER_CREATE',
      entity: 'User',
      entityId: created.id,
      newData: created,
    });

    return created;
  }

  async update(id: string, dto: UpdateUserDto, actorId: string) {
    const existing = await this.findOne(id);
    const data: Record<string, unknown> = {};

    if (dto.fullName !== undefined) data.fullName = dto.fullName.trim();
    if (dto.role !== undefined) data.role = dto.role;
    if (dto.businessId !== undefined) data.businessId = dto.businessId;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.password !== undefined) {
      data.passwordHash = await bcrypt.hash(dto.password, 10);
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data,
      select: USER_PUBLIC_SELECT,
    });

    await this.auditService.log({
      userId: actorId,
      action: 'USER_UPDATE',
      entity: 'User',
      entityId: id,
      oldData: existing,
      newData: updated,
    });

    return updated;
  }
}

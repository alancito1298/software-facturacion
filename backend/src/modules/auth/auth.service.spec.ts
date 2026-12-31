import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ArcaEnvironment,
  EmitterIvaCondition,
  UserRole,
} from '@prisma/client';
import bcrypt from 'bcryptjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  const createService = () => {
    const tx = {
      business: { create: vi.fn() },
      warehouse: { create: vi.fn() },
      customer: { create: vi.fn() },
      fiscalConfig: { create: vi.fn() },
      documentSequence: { createMany: vi.fn() },
      documentTemplate: { createMany: vi.fn() },
      category: { createMany: vi.fn() },
      user: { create: vi.fn() },
    };

    const prisma = {
      user: {
        findFirst: vi.fn(),
      },
      business: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      refreshToken: {
        create: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      $transaction: vi.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
    };
    const jwtService = {
      signAsync: vi.fn().mockResolvedValue('signed-access-token'),
    };
    const configService = {
      get: vi.fn((key: string) =>
        key === 'JWT_ACCESS_EXPIRES_IN' ? '15m' : 'test-secret-32-chars',
      ),
    };
    const auditService = {
      log: vi.fn().mockResolvedValue(undefined),
    };

    const service = new AuthService(
      prisma as never,
      jwtService as unknown as JwtService,
      configService as unknown as ConfigService,
      auditService as never,
    );

    return { service, prisma, tx, jwtService, auditService };
  };

  it('autentica un usuario activo y emite access + refresh token', async () => {
    const { service, prisma, auditService } = createService();
    const passwordHash = await bcrypt.hash('admin1234', 4);

    prisma.user.findFirst.mockResolvedValue({
      id: 'user-1',
      email: 'admin@ferreteria.local',
      username: 'admin',
      fullName: 'Administrador',
      role: UserRole.ADMIN,
      isActive: true,
      passwordHash,
    });
    prisma.refreshToken.create.mockResolvedValue({ id: 'rt-1' });

    const result = await service.login(
      { identifier: 'admin', password: 'admin1234' },
      '127.0.0.1',
    );

    expect(result.accessToken).toBe('signed-access-token');
    expect(result.refreshToken).toBeTruthy();
    expect(result.user.role).toBe(UserRole.ADMIN);
    expect(prisma.refreshToken.create).toHaveBeenCalledTimes(1);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AUTH_LOGIN', userId: 'user-1' }),
    );
  });

  it('rechaza contraseña incorrecta con UnauthorizedException', async () => {
    const { service, prisma } = createService();
    const passwordHash = await bcrypt.hash('correcta', 4);

    prisma.user.findFirst.mockResolvedValue({
      id: 'user-1',
      email: 'admin@ferreteria.local',
      username: 'admin',
      fullName: 'Administrador',
      role: UserRole.ADMIN,
      isActive: true,
      passwordHash,
    });

    await expect(
      service.login({ identifier: 'admin', password: 'incorrecta' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('registra un comercio completo preconfigurado y devuelve sesión autenticada', async () => {
    const { service, prisma, tx, auditService } = createService();
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.refreshToken.create.mockResolvedValue({ id: 'rt-new' });
    tx.business.create.mockResolvedValue({
      id: 'biz-new',
      code: 'AGROFIERROS',
      name: 'Agrofierros',
    });
    tx.user.create.mockResolvedValue({
      id: 'user-new',
      email: 'nuevo@agrofierros.com',
      username: 'agrofierros',
      fullName: 'Noelia Vollmuth',
      role: UserRole.VENDEDOR,
      businessId: 'biz-new',
    });

    const result = await service.register(
      {
        fullName: 'Noelia Vollmuth',
        username: 'Agrofierros',
        email: 'Nuevo@Agrofierros.com',
        password: 'claveSegura123',
        businessName: 'Agrofierros S.R.L.',
        tradeName: 'Agrofierros',
        cuit: '30-71234567-8',
        ivaCondition: EmitterIvaCondition.RESPONSABLE_INSCRIPTO,
        fiscalAddress: 'Ruta 9 Km 450, Córdoba',
        pointOfSale: 2,
        arcaEnvironment: ArcaEnvironment.MOCK,
        defaultFormat: 'TICKET_80',
        primaryColor: '#0f172a',
        accentColor: '#0284c7',
        initialCategories: ['Herramientas', 'Bulonería'],
      },
      '127.0.0.1',
    );

    expect(result.accessToken).toBe('signed-access-token');
    expect(result.user.role).toBe(UserRole.VENDEDOR);
    expect(result.user.business?.code).toBe('AGROFIERROS');
    expect(tx.warehouse.create).toHaveBeenCalledTimes(1);
    expect(tx.customer.create).toHaveBeenCalledTimes(1);
    expect(tx.fiscalConfig.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          cuit: '30712345678',
          pointOfSale: 2,
          ivaCondition: EmitterIvaCondition.RESPONSABLE_INSCRIPTO,
          isActive: true,
        }),
      }),
    );
    expect(tx.documentTemplate.createMany).toHaveBeenCalledTimes(1);
    expect(tx.category.createMany).toHaveBeenCalledTimes(1);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AUTH_REGISTER', entityId: 'biz-new' }),
    );
  });

  it('rechaza registro con email o usuario duplicado', async () => {
    const { service, prisma } = createService();
    prisma.user.findFirst.mockResolvedValue({
      email: 'duplicado@local.com',
      username: 'otro',
    });

    await expect(
      service.register({
        fullName: 'Test',
        username: 'nuevo_user',
        email: 'duplicado@local.com',
        password: 'password123',
        businessName: 'Mi Comercio',
        cuit: '20123456789',
        ivaCondition: EmitterIvaCondition.MONOTRIBUTISTA,
        fiscalAddress: 'Calle 123',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rechaza registro si el CUIT no tiene 11 dígitos', async () => {
    const { service } = createService();

    await expect(
      service.register({
        fullName: 'Test',
        username: 'nuevo_user',
        email: 'nuevo@local.com',
        password: 'password123',
        businessName: 'Mi Comercio',
        cuit: '12345',
        ivaCondition: EmitterIvaCondition.MONOTRIBUTISTA,
        fiscalAddress: 'Calle 123',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});

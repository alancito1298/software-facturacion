import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  const createService = () => {
    const prisma = {
      user: {
        findFirst: vi.fn(),
      },
      refreshToken: {
        create: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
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

    return { service, prisma, jwtService, auditService };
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
});

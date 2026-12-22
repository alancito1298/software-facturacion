import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import type { Request } from 'express';
import { Observable, from, switchMap } from 'rxjs';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../decorators/current-user.decorator.js';
import { TenantContextService } from './tenant-context.service.js';

@Injectable()
export class TenantInterceptor implements NestInterceptor {
  private defaultBusinessIdCache: string | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantContext: TenantContextService,
  ) {}

  private async getDefaultBusinessId(): Promise<string> {
    if (this.defaultBusinessIdCache) {
      return this.defaultBusinessIdCache;
    }
    const existing = await this.prisma.business.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (existing) {
      this.defaultBusinessIdCache = existing.id;
      return existing.id;
    }
    const created = await this.prisma.business.create({
      data: {
        code: 'PRINCIPAL',
        name: 'Comercio Principal',
        isActive: true,
      },
      select: { id: true },
    });
    this.defaultBusinessIdCache = created.id;
    return created.id;
  }

  private async resolveBusinessId(
    req: Request & { user?: AuthenticatedUser & { businessId?: string | null } },
  ): Promise<{ businessId: string; isAdmin: boolean } | null> {
    const user = req.user;
    if (!user) return null;

    const isAdmin = user.role === UserRole.ADMIN;

    // VENDEDOR siempre queda aislado estrictamente a su comercio asignado
    if (!isAdmin) {
      const dbUser = await this.prisma.user.findUnique({
        where: { id: user.id },
        select: { businessId: true },
      });
      const businessId = dbUser?.businessId || (await this.getDefaultBusinessId());
      return { businessId, isAdmin: false };
    }

    // ADMIN puede elegir cualquier comercio activo mediante el header X-Business-Id
    const headerVal = req.headers['x-business-id'];
    const requestedId = Array.isArray(headerVal) ? headerVal[0] : headerVal;
    if (requestedId && requestedId.trim()) {
      const found = await this.prisma.business.findUnique({
        where: { id: requestedId.trim() },
        select: { id: true },
      });
      if (found) {
        return { businessId: found.id, isAdmin: true };
      }
    }

    const defaultId = await this.getDefaultBusinessId();
    return { businessId: defaultId, isAdmin: true };
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context
      .switchToHttp()
      .getRequest<
        Request & { user?: AuthenticatedUser & { businessId?: string | null } }
      >();

    if (!req?.user) {
      return next.handle();
    }

    return from(this.resolveBusinessId(req)).pipe(
      switchMap((resolved) => {
        if (!resolved) {
          return next.handle();
        }
        return new Observable((subscriber) => {
          let innerSub: { unsubscribe: () => void } | undefined;
          this.tenantContext.run(resolved, () => {
            innerSub = next.handle().subscribe(subscriber);
          });
          return () => innerSub?.unsubscribe();
        });
      }),
    );
  }
}

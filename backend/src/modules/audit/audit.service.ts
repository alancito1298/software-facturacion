import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface AuditEntryInput {
  userId?: string;
  action: string;
  entity: string;
  entityId?: string;
  oldData?: unknown;
  newData?: unknown;
  ipAddress?: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(entry: AuditEntryInput): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        userId: entry.userId,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId,
        oldData:
          entry.oldData !== undefined
            ? (entry.oldData as Prisma.InputJsonValue)
            : undefined,
        newData:
          entry.newData !== undefined
            ? (entry.newData as Prisma.InputJsonValue)
            : undefined,
        ipAddress: entry.ipAddress,
      },
    });
  }
}

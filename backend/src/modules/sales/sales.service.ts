import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CurrentAccountMovementType,
  DocIdentityType,
  DocumentStatus,
  DocumentType,
  EmitterIvaCondition,
  PaymentMethod,
  Prisma,
  StockMovementType,
} from '@prisma/client';
import { TenantContextService } from '../../common/tenant/tenant-context.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ArcaService } from '../arca/arca.service.js';
import type { ArcaIvaBreakdownItem } from '../arca/interfaces/arca.interface.js';
import {
  DOC_IDENTITY_TO_ARCA_TIPO,
  DOCUMENT_TYPE_TO_CBTE_TIPO,
  isFiscalDocumentType,
  IVA_CONDITION_TO_RECEPTOR_ID,
  mapIvaRateToArcaId,
  resolveCreditNoteType,
  resolveDebitNoteType,
  resolveInvoiceDocumentType,
} from '../arca/mappers/arca-fiscal.mapper.js';
import { AuditService } from '../audit/audit.service.js';
import { CurrentAccountService } from '../current-account/current-account.service.js';
import { StockService } from '../stock/stock.service.js';
import {
  ConvertBudgetDto,
  CreateCreditNoteDto,
  CreateDebitNoteDto,
  CreateSaleDto,
  SaleDocumentMode,
  SendToCurrentAccountDto,
} from './dto/sale.dto.js';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round4(n: number): number {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

@Injectable()
export class SalesService {
  // Cola en memoria por (pointOfSale:cbteTipo) para serializar autorizaciones ARCA en el proceso
  private readonly arcaLocks = new Map<string, Promise<unknown>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly stockService: StockService,
    private readonly currentAccountService: CurrentAccountService,
    private readonly arcaService: ArcaService,
    private readonly auditService: AuditService,
    private readonly tenantContext: TenantContextService,
  ) {}

  async createSale(dto: CreateSaleDto, userId: string) {
    const existing = await this.prisma.document.findUnique({
      where: { idempotencyKey: dto.idempotencyKey },
      include: this.documentFullInclude(),
    });
    if (existing) {
      return existing;
    }

    const isBudget = dto.documentMode === SaleDocumentMode.PRESUPUESTO;
    const isFiscal = dto.documentMode === SaleDocumentMode.FACTURA_ARCA;

    if (isFiscal && !dto.customerId) {
      throw new BadRequestException(
        'Debés seleccionar un cliente o Consumidor Final antes de facturar.',
      );
    }

    const createdDoc = await this.prisma.$transaction(async (tx) => {
      const fiscalConfig = await this.getOrDefaultFiscalConfig(tx);
      const warehouse = await this.getOrDefaultWarehouse(tx);
      const customer = await this.resolveCustomer(tx, dto.customerId);

      const productIds = Array.from(new Set(dto.items.map((i) => i.productId)));
      const products = await tx.product.findMany({
        where: { id: { in: productIds }, isActive: true },
      });
      const productMap = new Map(products.map((p) => [p.id, p]));

      const computedItems = dto.items.map((item) => {
        const product = productMap.get(item.productId);
        if (!product) {
          throw new NotFoundException(
            `Producto ${item.productId} no encontrado o inactivo.`,
          );
        }

        const unitPrice = round2(item.unitPrice ?? Number(product.salePrice));
        const lineTotal = round2(unitPrice * item.quantity);
        const ivaRate =
          fiscalConfig.ivaCondition === EmitterIvaCondition.MONOTRIBUTISTA
            ? 0
            : Number(product.ivaRate);
        const netUnitPrice =
          ivaRate > 0 ? round4(unitPrice / (1 + ivaRate / 100)) : round4(unitPrice);
        const lineNetTotal =
          ivaRate > 0 ? round2(lineTotal / (1 + ivaRate / 100)) : lineTotal;
        const ivaAmount = round2(lineTotal - lineNetTotal);

        return {
          productId: product.id,
          skuSnapshot: product.sku,
          nameSnapshot: product.name,
          quantity: item.quantity,
          unitPrice,
          netUnitPrice,
          ivaRate,
          ivaAmount,
          lineNetTotal,
          lineTotal,
        };
      });

      const totalAmount = round2(
        computedItems.reduce((sum, i) => sum + i.lineTotal, 0),
      );
      const subtotalNet = round2(
        computedItems.reduce((sum, i) => sum + i.lineNetTotal, 0),
      );
      const ivaTotal = round2(totalAmount - subtotalNet);

      const payments = dto.payments ?? [];
      if (!isBudget) {
        this.validatePaymentsTotal(payments, totalAmount);
      }

      const documentType = isBudget
        ? DocumentType.PRESUPUESTO
        : dto.documentMode === SaleDocumentMode.REMITO
          ? DocumentType.REMITO
          : resolveInvoiceDocumentType(
              fiscalConfig.ivaCondition,
              customer.ivaCondition,
            );

      const status = isFiscal
        ? DocumentStatus.PENDIENTE_ARCA
        : DocumentStatus.EMITIDO;

      const assignedNumber = isFiscal
        ? null
        : await this.nextInternalNumber(tx, fiscalConfig.pointOfSale, documentType);

      const businessId = this.tenantContext.getBusinessId();
      const document = await tx.document.create({
        data: {
          businessId,
          idempotencyKey: dto.idempotencyKey,
          type: documentType,
          status,
          pointOfSale: fiscalConfig.pointOfSale,
          number: assignedNumber,
          customerId: customer.id,
          customerName: customer.businessName,
          customerDocType: customer.docType,
          customerDocNum: customer.docNumber,
          customerIvaCond: customer.ivaCondition,
          customerAddress: customer.fiscalAddress,
          subtotalNet,
          ivaTotal,
          totalAmount,
          affectsStock: !isBudget,
          notes: dto.notes?.trim() || null,
          userId,
          items: { create: computedItems },
          payments: {
            create: payments.map((p) => ({
              method: p.method,
              amount: p.amount,
              reference: p.reference?.trim() || null,
            })),
          },
        },
      });

      if (!isBudget) {
        const movementType =
          dto.documentMode === SaleDocumentMode.REMITO
            ? StockMovementType.REMITO_OUT
            : StockMovementType.SALE_OUT;

        for (const item of computedItems) {
          await this.stockService.applyMovementInTx(tx, {
            productId: item.productId,
            warehouseId: warehouse.id,
            type: movementType,
            quantityDelta: -item.quantity,
            documentId: document.id,
            reason: `${documentType} #${assignedNumber ?? 'PEND-ARCA'}`,
            userId,
            allowNegativeStock: fiscalConfig.allowNegativeStock,
          });
        }

        const ctaCteAmount = round2(
          payments
            .filter((p) => p.method === PaymentMethod.CUENTA_CORRIENTE)
            .reduce((sum, p) => sum + p.amount, 0),
        );

        if (ctaCteAmount > 0) {
          await this.currentAccountService.applyMovementInTx(tx, {
            customerId: customer.id,
            type: CurrentAccountMovementType.DEBIT_SALE,
            amountDelta: ctaCteAmount,
            documentId: document.id,
            description: `Cargo ${documentType}${assignedNumber ? ` #${String(assignedNumber).padStart(8, '0')}` : ''}`,
            userId,
            checkCreditLimit: true,
          });
        }
      }

      if (isFiscal) {
        const cbteTipo = DOCUMENT_TYPE_TO_CBTE_TIPO[documentType]!;
        await tx.arcaAuthorization.create({
          data: {
            documentId: document.id,
            environment: fiscalConfig.arcaEnvironment,
            cbteTipo,
            pointOfSale: fiscalConfig.pointOfSale,
            attempts: 0,
          },
        });
      }

      return document;
    });

    await this.auditService.log({
      userId,
      action: 'DOCUMENT_CREATE',
      entity: 'Document',
      entityId: createdDoc.id,
      newData: {
        type: createdDoc.type,
        status: createdDoc.status,
        totalAmount: createdDoc.totalAmount,
      },
    });

    // FASE 2 fuera de la transacción DB: solicitud de CAE ante ARCA
    if (isFiscal) {
      return this.authorizeDocumentWithArca(createdDoc.id, userId);
    }

    return this.getDocumentFull(createdDoc.id);
  }

  async convertBudget(budgetId: string, dto: ConvertBudgetDto, userId: string) {
    const budget = await this.prisma.document.findUnique({
      where: { id: budgetId },
      include: { items: true },
    });

    if (!budget) {
      throw new NotFoundException('Presupuesto no encontrado.');
    }
    if (budget.type !== DocumentType.PRESUPUESTO) {
      throw new BadRequestException('El comprobante indicado no es un presupuesto.');
    }
    if (budget.status === DocumentStatus.CONVERTIDO) {
      throw new BadRequestException('Este presupuesto ya fue convertido previamente.');
    }

    const itemsWithProduct = budget.items.filter((i) => i.productId !== null);
    if (itemsWithProduct.length === 0) {
      throw new BadRequestException(
        'El presupuesto no tiene productos válidos para convertir.',
      );
    }

    const converted = await this.createSale(
      {
        idempotencyKey: dto.idempotencyKey,
        documentMode: dto.documentMode,
        customerId: budget.customerId,
        items: itemsWithProduct.map((i) => ({
          productId: i.productId!,
          quantity: i.quantity,
          unitPrice: Number(i.unitPrice),
        })),
        payments: dto.payments,
        notes:
          dto.notes?.trim() ||
          `Generado desde Presupuesto #${String(budget.number ?? 0).padStart(8, '0')}`,
      },
      userId,
    );

    await this.prisma.$transaction([
      this.prisma.document.update({
        where: { id: converted.id },
        data: { sourceDocumentId: budget.id },
      }),
      this.prisma.document.update({
        where: { id: budget.id },
        data: { status: DocumentStatus.CONVERTIDO },
      }),
    ]);

    return this.getDocumentFull(converted.id);
  }

  async createCreditNote(
    originalDocId: string,
    dto: CreateCreditNoteDto,
    userId: string,
  ) {
    const existing = await this.prisma.document.findUnique({
      where: { idempotencyKey: dto.idempotencyKey },
      include: this.documentFullInclude(),
    });
    if (existing) return existing;

    const original = await this.prisma.document.findUnique({
      where: { id: originalDocId },
      include: { items: true, payments: true, arcaAuth: true },
    });

    if (!original) {
      throw new NotFoundException('Comprobante original no encontrado.');
    }
    if (original.type === DocumentType.PRESUPUESTO) {
      throw new BadRequestException(
        'No corresponde emitir Nota de Crédito sobre un presupuesto.',
      );
    }
    if (
      isFiscalDocumentType(original.type) &&
      original.status !== DocumentStatus.AUTORIZADO
    ) {
      throw new BadRequestException(
        'Solo se puede emitir Nota de Crédito fiscal sobre un comprobante ya AUTORIZADO en ARCA.',
      );
    }

    const ncType = resolveCreditNoteType(original.type);
    const isFiscal = isFiscalDocumentType(ncType);
    const restockItems = dto.restockItems ?? true;

    const createdDoc = await this.prisma.$transaction(async (tx) => {
      const fiscalConfig = await this.getOrDefaultFiscalConfig(tx);
      const warehouse = await this.getOrDefaultWarehouse(tx);

      const sourceItems =
        dto.items && dto.items.length > 0
          ? dto.items.map((input) => {
              const origItem = original.items.find(
                (oi) => oi.productId === input.productId,
              );
              if (!origItem) {
                throw new BadRequestException(
                  `El producto ${input.productId} no pertenece al comprobante original.`,
                );
              }
              if (input.quantity > origItem.quantity) {
                throw new BadRequestException(
                  `Cantidad a devolver (${input.quantity}) supera lo vendido (${origItem.quantity}) en ${origItem.nameSnapshot}.`,
                );
              }
              const unitPrice = round2(input.unitPrice ?? Number(origItem.unitPrice));
              const lineTotal = round2(unitPrice * input.quantity);
              const ivaRate = Number(origItem.ivaRate);
              const netUnitPrice =
                ivaRate > 0 ? round4(unitPrice / (1 + ivaRate / 100)) : round4(unitPrice);
              const lineNetTotal =
                ivaRate > 0 ? round2(lineTotal / (1 + ivaRate / 100)) : lineTotal;
              const ivaAmount = round2(lineTotal - lineNetTotal);
              return {
                productId: origItem.productId,
                skuSnapshot: origItem.skuSnapshot,
                nameSnapshot: origItem.nameSnapshot,
                quantity: input.quantity,
                unitPrice,
                netUnitPrice,
                ivaRate,
                ivaAmount,
                lineNetTotal,
                lineTotal,
              };
            })
          : original.items.map((origItem) => ({
              productId: origItem.productId,
              skuSnapshot: origItem.skuSnapshot,
              nameSnapshot: origItem.nameSnapshot,
              quantity: origItem.quantity,
              unitPrice: Number(origItem.unitPrice),
              netUnitPrice: Number(origItem.netUnitPrice),
              ivaRate: Number(origItem.ivaRate),
              ivaAmount: Number(origItem.ivaAmount),
              lineNetTotal: Number(origItem.lineNetTotal),
              lineTotal: Number(origItem.lineTotal),
            }));

      const totalAmount = round2(
        sourceItems.reduce((sum, i) => sum + i.lineTotal, 0),
      );
      const subtotalNet = round2(
        sourceItems.reduce((sum, i) => sum + i.lineNetTotal, 0),
      );
      const ivaTotal = round2(totalAmount - subtotalNet);

      const assignedNumber = isFiscal
        ? null
        : await this.nextInternalNumber(tx, fiscalConfig.pointOfSale, ncType);

      const ncDoc = await tx.document.create({
        data: {
          idempotencyKey: dto.idempotencyKey,
          type: ncType,
          status: isFiscal
            ? DocumentStatus.PENDIENTE_ARCA
            : DocumentStatus.EMITIDO,
          pointOfSale: fiscalConfig.pointOfSale,
          number: assignedNumber,
          customerId: original.customerId,
          customerName: original.customerName,
          customerDocType: original.customerDocType,
          customerDocNum: original.customerDocNum,
          customerIvaCond: original.customerIvaCond,
          customerAddress: original.customerAddress,
          subtotalNet,
          ivaTotal,
          totalAmount,
          relatedDocumentId: original.id,
          affectsStock: restockItems,
          notes: dto.reason?.trim() || 'Nota de Crédito por devolución',
          userId,
          items: { create: sourceItems },
        },
      });

      if (restockItems) {
        for (const item of sourceItems) {
          if (!item.productId) continue;
          await this.stockService.applyMovementInTx(tx, {
            productId: item.productId,
            warehouseId: warehouse.id,
            type: StockMovementType.RETURN_IN,
            quantityDelta: item.quantity,
            documentId: ncDoc.id,
            reason: `Devolución ${ncType} sobre ${original.type} #${original.number ?? ''}`,
            userId,
            allowNegativeStock: true,
          });
        }
      }

      const usedCtaCte = original.payments.some(
        (p) => p.method === PaymentMethod.CUENTA_CORRIENTE,
      );
      if ((dto.creditCurrentAccount ?? true) && usedCtaCte) {
        await this.currentAccountService.applyMovementInTx(tx, {
          customerId: original.customerId,
          type: CurrentAccountMovementType.CREDIT_NOTE,
          amountDelta: -totalAmount,
          documentId: ncDoc.id,
          description: `Crédito ${ncType} por devolución`,
          userId,
          checkCreditLimit: false,
        });
      }

      if (isFiscal) {
        await tx.arcaAuthorization.create({
          data: {
            documentId: ncDoc.id,
            environment: fiscalConfig.arcaEnvironment,
            cbteTipo: DOCUMENT_TYPE_TO_CBTE_TIPO[ncType]!,
            pointOfSale: fiscalConfig.pointOfSale,
            attempts: 0,
          },
        });
      }

      return ncDoc;
    });

    await this.auditService.log({
      userId,
      action: 'CREDIT_NOTE_CREATE',
      entity: 'Document',
      entityId: createdDoc.id,
      newData: { relatedDocumentId: original.id, restockItems },
    });

    if (isFiscal) {
      return this.authorizeDocumentWithArca(createdDoc.id, userId);
    }

    return this.getDocumentFull(createdDoc.id);
  }

  async createDebitNote(
    originalDocId: string,
    dto: CreateDebitNoteDto,
    userId: string,
  ) {
    const existing = await this.prisma.document.findUnique({
      where: { idempotencyKey: dto.idempotencyKey },
      include: this.documentFullInclude(),
    });
    if (existing) return existing;

    const original = await this.prisma.document.findUnique({
      where: { id: originalDocId },
    });
    if (!original) {
      throw new NotFoundException('Comprobante original no encontrado.');
    }
    if (original.type === DocumentType.PRESUPUESTO) {
      throw new BadRequestException(
        'No corresponde emitir Nota de Débito sobre un presupuesto.',
      );
    }

    const ndType = resolveDebitNoteType(original.type);
    const isFiscal = isFiscalDocumentType(ndType);

    const createdDoc = await this.prisma.$transaction(async (tx) => {
      const fiscalConfig = await this.getOrDefaultFiscalConfig(tx);
      const ivaRate =
        fiscalConfig.ivaCondition === EmitterIvaCondition.MONOTRIBUTISTA
          ? 0
          : 21;
      const totalAmount = round2(dto.amount);
      const subtotalNet =
        ivaRate > 0 ? round2(totalAmount / (1 + ivaRate / 100)) : totalAmount;
      const ivaTotal = round2(totalAmount - subtotalNet);

      const assignedNumber = isFiscal
        ? null
        : await this.nextInternalNumber(tx, fiscalConfig.pointOfSale, ndType);

      const ndDoc = await tx.document.create({
        data: {
          idempotencyKey: dto.idempotencyKey,
          type: ndType,
          status: isFiscal
            ? DocumentStatus.PENDIENTE_ARCA
            : DocumentStatus.EMITIDO,
          pointOfSale: fiscalConfig.pointOfSale,
          number: assignedNumber,
          customerId: original.customerId,
          customerName: original.customerName,
          customerDocType: original.customerDocType,
          customerDocNum: original.customerDocNum,
          customerIvaCond: original.customerIvaCond,
          customerAddress: original.customerAddress,
          subtotalNet,
          ivaTotal,
          totalAmount,
          relatedDocumentId: original.id,
          affectsStock: false,
          notes: dto.concept.trim(),
          userId,
          items: {
            create: [
              {
                skuSnapshot: 'ND',
                nameSnapshot: dto.concept.trim(),
                quantity: 1,
                unitPrice: totalAmount,
                netUnitPrice: subtotalNet,
                ivaRate,
                ivaAmount: ivaTotal,
                lineNetTotal: subtotalNet,
                lineTotal: totalAmount,
              },
            ],
          },
        },
      });

      if (dto.chargeCurrentAccount) {
        await this.currentAccountService.applyMovementInTx(tx, {
          customerId: original.customerId,
          type: CurrentAccountMovementType.DEBIT_NOTE,
          amountDelta: totalAmount,
          documentId: ndDoc.id,
          description: `Nota de Débito: ${dto.concept.trim()}`,
          userId,
          checkCreditLimit: false,
        });
      }

      if (isFiscal) {
        await tx.arcaAuthorization.create({
          data: {
            documentId: ndDoc.id,
            environment: fiscalConfig.arcaEnvironment,
            cbteTipo: DOCUMENT_TYPE_TO_CBTE_TIPO[ndType]!,
            pointOfSale: fiscalConfig.pointOfSale,
            attempts: 0,
          },
        });
      }

      return ndDoc;
    });

    if (isFiscal) {
      return this.authorizeDocumentWithArca(createdDoc.id, userId);
    }

    return this.getDocumentFull(createdDoc.id);
  }

  /**
   * Reintento idempotente ante ARCA (también ejecutado automáticamente al emitir).
   * - Serializa solicitudes por (pointOfSale, cbteTipo)
   * - Si hubo un cbteNro intentado previamente, consulta FECompConsultar para evitar duplicar facturas
   */
  async authorizeDocumentWithArca(documentId: string, userId: string) {
    const doc = await this.prisma.document.findUnique({
      where: { id: documentId },
      include: {
        items: true,
        arcaAuth: true,
        relatedDocument: { include: { arcaAuth: true } },
      },
    });

    if (!doc || !doc.arcaAuth) {
      throw new NotFoundException(
        'Comprobante fiscal no encontrado para autorizar en ARCA.',
      );
    }

    if (doc.status === DocumentStatus.AUTORIZADO && doc.arcaAuth.cae) {
      return this.getDocumentFull(documentId);
    }

    const lockKey = `${doc.pointOfSale}:${doc.arcaAuth.cbteTipo}`;

    return this.withArcaLock(lockKey, async () => {
      const fiscalConfig =
        (await this.prisma.fiscalConfig.findFirst({
          where: { isActive: true },
          orderBy: { updatedAt: 'desc' },
        })) ??
        (await this.prisma.fiscalConfig.findFirst({
          orderBy: { createdAt: 'asc' },
        }));
      const emitterCuit = fiscalConfig?.cuit ?? '20111111112';
      const cbteTipo = doc.arcaAuth!.cbteTipo;

      try {
        // Paso anti-duplicación: si ya se intentó un cbteNro, consultarlo en ARCA primero
        if (doc.arcaAuth!.cbteNro) {
          const existing = await this.arcaService.queryVoucher(
            doc.pointOfSale,
            cbteTipo,
            doc.arcaAuth!.cbteNro,
          );
          if (existing.found && existing.cae) {
            await this.persistArcaSuccess({
              documentId: doc.id,
              emitterCuit,
              pointOfSale: doc.pointOfSale,
              cbteTipo,
              cbteNro: doc.arcaAuth!.cbteNro,
              issueDate: doc.issueDate,
              totalAmount: Number(doc.totalAmount),
              customerDocType: doc.customerDocType,
              customerDocNum: doc.customerDocNum,
              cae: existing.cae,
              caeExpirationDate: existing.caeExpirationDate ?? new Date(),
              requestPayload:
                (doc.arcaAuth!.requestPayload as Record<string, unknown>) ?? {},
              responsePayload: existing.raw ?? {},
              observations: [],
            });
            return this.getDocumentFull(doc.id);
          }
        }

        const lastNro = await this.arcaService.getLastAuthorizedNumber(
          doc.pointOfSale,
          cbteTipo,
        );
        const nextNro = lastNro + 1;

        await this.prisma.arcaAuthorization.update({
          where: { documentId: doc.id },
          data: {
            cbteNro: nextNro,
            attempts: { increment: 1 },
            lastAttemptAt: new Date(),
            lastError: null,
          },
        });

        const ivaItems = this.buildIvaBreakdown(doc.type, doc.items);
        const docTipo = DOC_IDENTITY_TO_ARCA_TIPO[doc.customerDocType];
        const docNro = doc.customerDocNum
          ? Number(doc.customerDocNum.replace(/\D/g, ''))
          : 0;
        const condicionIvaReceptorId =
          IVA_CONDITION_TO_RECEPTOR_ID[doc.customerIvaCond];

        const associatedVouchers =
          doc.relatedDocument?.arcaAuth && doc.relatedDocument.number
            ? [
                {
                  tipo: doc.relatedDocument.arcaAuth.cbteTipo,
                  ptoVta: doc.relatedDocument.pointOfSale,
                  nro: doc.relatedDocument.number,
                  cuit: emitterCuit,
                },
              ]
            : undefined;

        const result = await this.arcaService.authorizeVoucher({
          emitterCuit,
          pointOfSale: doc.pointOfSale,
          cbteTipo,
          cbteNro: nextNro,
          issueDate: doc.issueDate,
          concept: 1,
          docTipo,
          docNro,
          condicionIvaReceptorId,
          impTotal: Number(doc.totalAmount),
          impNeto: Number(doc.subtotalNet),
          impIva: Number(doc.ivaTotal),
          ivaItems,
          associatedVouchers,
        });

        if (result.approved && result.cae) {
          await this.persistArcaSuccess({
            documentId: doc.id,
            emitterCuit,
            pointOfSale: doc.pointOfSale,
            cbteTipo,
            cbteNro: nextNro,
            issueDate: doc.issueDate,
            totalAmount: Number(doc.totalAmount),
            customerDocType: doc.customerDocType,
            customerDocNum: doc.customerDocNum,
            cae: result.cae,
            caeExpirationDate: result.caeExpirationDate ?? new Date(),
            requestPayload: result.requestPayload,
            responsePayload: result.responsePayload,
            observations: result.observations,
          });
        } else {
          await this.prisma.$transaction([
            this.prisma.document.update({
              where: { id: doc.id },
              data: { status: DocumentStatus.RECHAZADO_ARCA },
            }),
            this.prisma.arcaAuthorization.update({
              where: { documentId: doc.id },
              data: {
                cbteNro: null,
                requestPayload: result.requestPayload as Prisma.InputJsonValue,
                responsePayload:
                  result.responsePayload as Prisma.InputJsonValue,
                observations: result.observations as Prisma.InputJsonValue,
                lastError:
                  result.observations.map((o) => o.message).join('; ') ||
                  'Rechazado por ARCA',
              },
            }),
          ]);
        }

        await this.auditService.log({
          userId,
          action: result.approved ? 'ARCA_AUTHORIZED' : 'ARCA_REJECTED',
          entity: 'Document',
          entityId: doc.id,
          newData: { cbteNro: nextNro, cae: result.cae ?? null },
        });
      } catch (error) {
        // Resiliencia: mantiene la venta guardada en PENDIENTE_ARCA con el detalle del error
        const message =
          error instanceof Error ? error.message : 'Error de conexión con ARCA';
        await this.prisma.arcaAuthorization.update({
          where: { documentId: doc.id },
          data: {
            lastError: message,
            lastAttemptAt: new Date(),
          },
        });
      }

      return this.getDocumentFull(doc.id);
    });
  }

  private async persistArcaSuccess(params: {
    documentId: string;
    emitterCuit: string;
    pointOfSale: number;
    cbteTipo: number;
    cbteNro: number;
    issueDate: Date;
    totalAmount: number;
    customerDocType: DocIdentityType;
    customerDocNum: string | null;
    cae: string;
    caeExpirationDate: Date;
    requestPayload: Record<string, unknown>;
    responsePayload: Record<string, unknown>;
    observations: Array<{ code: number; message: string }>;
  }) {
    const qr = this.arcaService.buildQrData({
      issueDate: params.issueDate,
      emitterCuit: params.emitterCuit,
      pointOfSale: params.pointOfSale,
      cbteTipo: params.cbteTipo,
      cbteNro: params.cbteNro,
      totalAmount: params.totalAmount,
      customerDocType: DOC_IDENTITY_TO_ARCA_TIPO[params.customerDocType],
      customerDocNumber: params.customerDocNum
        ? Number(params.customerDocNum.replace(/\D/g, ''))
        : 0,
      cae: params.cae,
    });

    await this.prisma.$transaction([
      this.prisma.document.update({
        where: { id: params.documentId },
        data: {
          status: DocumentStatus.AUTORIZADO,
          number: params.cbteNro,
        },
      }),
      this.prisma.arcaAuthorization.update({
        where: { documentId: params.documentId },
        data: {
          cbteNro: params.cbteNro,
          cae: params.cae,
          caeExpirationDate: params.caeExpirationDate,
          qrPayload: qr.payload as Prisma.InputJsonValue,
          qrUrl: qr.url,
          requestPayload: params.requestPayload as Prisma.InputJsonValue,
          responsePayload: params.responsePayload as Prisma.InputJsonValue,
          observations: params.observations as Prisma.InputJsonValue,
          lastError: null,
        },
      }),
    ]);
  }

  private buildIvaBreakdown(
    docType: DocumentType,
    items: Array<{
      ivaRate: Prisma.Decimal;
      lineNetTotal: Prisma.Decimal;
      ivaAmount: Prisma.Decimal;
    }>,
  ): ArcaIvaBreakdownItem[] {
    if (
      docType === DocumentType.FACTURA_C ||
      docType === DocumentType.NOTA_CREDITO_C ||
      docType === DocumentType.NOTA_DEBITO_C
    ) {
      return [];
    }

    const grouped = new Map<number, ArcaIvaBreakdownItem>();
    for (const item of items) {
      const rate = Number(item.ivaRate);
      const id = mapIvaRateToArcaId(rate);
      const current = grouped.get(id) ?? { id, baseImp: 0, importe: 0 };
      current.baseImp = round2(current.baseImp + Number(item.lineNetTotal));
      current.importe = round2(current.importe + Number(item.ivaAmount));
      grouped.set(id, current);
    }

    return Array.from(grouped.values());
  }

  private validatePaymentsTotal(
    payments: Array<{ amount: number }>,
    expectedTotal: number,
  ) {
    if (payments.length === 0) {
      throw new BadRequestException(
        'Debés indicar al menos un medio de pago para emitir este comprobante.',
      );
    }
    const paid = round2(payments.reduce((sum, p) => sum + p.amount, 0));
    if (Math.abs(paid - expectedTotal) > 0.05) {
      throw new BadRequestException(
        `La suma de los pagos ($ ${paid.toFixed(2)}) no coincide con el total del comprobante ($ ${expectedTotal.toFixed(2)}).`,
      );
    }
  }

  private async nextInternalNumber(
    tx: Prisma.TransactionClient,
    pointOfSale: number,
    type: DocumentType,
  ): Promise<number> {
    const businessId = this.tenantContext.getBusinessId();
    const existing = await tx.documentSequence.findFirst({
      where: { businessId, pointOfSale, type },
    });
    if (existing) {
      const updated = await tx.documentSequence.update({
        where: { id: existing.id },
        data: { lastNumber: { increment: 1 } },
      });
      return updated.lastNumber;
    }
    const created = await tx.documentSequence.create({
      data: { businessId, pointOfSale, type, lastNumber: 1 },
    });
    return created.lastNumber;
  }

  async sendDocumentToCurrentAccount(
    documentId: string,
    dto: SendToCurrentAccountDto,
    userId: string,
  ) {
    const businessId = this.tenantContext.getBusinessId();

    const updated = await this.prisma.$transaction(async (tx) => {
      const doc = await tx.document.findFirst({
        where: { id: documentId, businessId },
        include: {
          payments: true,
          customer: true,
        },
      });

      if (!doc) {
        throw new NotFoundException('Comprobante no encontrado.');
      }

      const allowedTypes: DocumentType[] = [
        DocumentType.FACTURA_A,
        DocumentType.FACTURA_B,
        DocumentType.FACTURA_C,
        DocumentType.REMITO,
      ];
      if (!allowedTypes.includes(doc.type)) {
        throw new BadRequestException(
          'Solo se pueden enviar Facturas o Remitos a Cuenta Corriente.',
        );
      }

      if (
        doc.status === DocumentStatus.ANULADO ||
        doc.status === DocumentStatus.CONVERTIDO ||
        doc.status === DocumentStatus.DRAFT
      ) {
        throw new BadRequestException(
          `No se puede enviar a Cuenta Corriente un comprobante en estado ${doc.status}.`,
        );
      }

      const existingDebit = await tx.currentAccountMovement.findFirst({
        where: {
          documentId: doc.id,
          type: CurrentAccountMovementType.DEBIT_SALE,
        },
        select: { id: true },
      });

      const alreadyInCurrentAccount =
        doc.payments.some((p) => p.method === PaymentMethod.CUENTA_CORRIENTE) ||
        Boolean(existingDebit);
      if (alreadyInCurrentAccount) {
        throw new BadRequestException(
          'Este comprobante ya fue enviado a Cuenta Corriente.',
        );
      }

      const targetCustomerId = dto.customerId ?? doc.customerId;
      const targetCustomer = targetCustomerId
        ? await tx.customer.findFirst({
            where: { id: targetCustomerId, businessId },
          })
        : null;

      if (!targetCustomer || targetCustomer.isGenericFinal) {
        throw new BadRequestException(
          'Para enviar a Cuenta Corriente debés seleccionar un cliente nominado (no Consumidor Final).',
        );
      }

      const amount = round2(Number(doc.totalAmount));
      if (amount <= 0) {
        throw new BadRequestException(
          'El importe del comprobante debe ser mayor a cero.',
        );
      }

      await tx.documentPayment.deleteMany({
        where: { documentId: doc.id },
      });

      await tx.documentPayment.create({
        data: {
          documentId: doc.id,
          method: PaymentMethod.CUENTA_CORRIENTE,
          amount,
          reference:
            dto.notes?.trim() || 'Enviado a Cta. Cte. desde Comprobantes',
        },
      });

      if (!doc.customerId || doc.customer?.isGenericFinal) {
        await tx.document.update({
          where: { id: doc.id },
          data: { customerId: targetCustomer.id },
        });
      }

      const formattedNumber =
        doc.number !== null
          ? `${String(doc.pointOfSale).padStart(4, '0')}-${String(doc.number).padStart(8, '0')}`
          : doc.id.slice(0, 8);

      await this.currentAccountService.applyMovementInTx(tx, {
        customerId: targetCustomer.id,
        type: CurrentAccountMovementType.DEBIT_SALE,
        amountDelta: amount,
        documentId: doc.id,
        description: `${doc.type.replace(/_/g, ' ')} ${formattedNumber} (enviado a Cta. Cte.)${dto.notes?.trim() ? ` · ${dto.notes.trim()}` : ''}`,
        userId,
        checkCreditLimit: true,
      });

      return tx.document.findUnique({
        where: { id: doc.id },
        include: this.documentFullInclude(),
      });
    });

    await this.auditService.log({
      userId,
      action: 'DOCUMENT_SEND_TO_CURRENT_ACCOUNT',
      entity: 'Document',
      entityId: documentId,
      newData: {
        customerId: dto.customerId ?? updated?.customerId,
        notes: dto.notes ?? null,
      },
    });

    return updated;
  }

  private async resolveCustomer(
    tx: Prisma.TransactionClient,
    customerId?: string,
  ) {
    const businessId = this.tenantContext.getBusinessId();
    if (customerId) {
      const customer = await tx.customer.findFirst({
        where: { id: customerId, businessId },
      });
      if (!customer) {
        throw new NotFoundException('Cliente seleccionado no encontrado.');
      }
      return customer;
    }

    const generic = await tx.customer.findFirst({
      where: { businessId, isGenericFinal: true },
    });
    if (generic) return generic;

    return tx.customer.create({
      data: {
        businessId,
        businessName: 'Consumidor Final',
        docType: DocIdentityType.SIN_IDENTIFICAR,
        isGenericFinal: true,
      },
    });
  }

  private async getOrDefaultFiscalConfig(tx: Prisma.TransactionClient) {
    const businessId = this.tenantContext.getBusinessId();
    const existing =
      (await tx.fiscalConfig.findFirst({
        where: { businessId, isActive: true },
        orderBy: { updatedAt: 'desc' },
      })) ??
      (await tx.fiscalConfig.findFirst({
        where: { businessId },
        orderBy: { createdAt: 'asc' },
      }));
    if (existing) return existing;

    return tx.fiscalConfig.create({
      data: {
        businessId,
        name: 'Perfil Principal',
        isActive: true,
        cuit: '20111111112',
        businessName: 'Comercio sin configurar',
        fiscalAddress: 'Dirección sin configurar',
        pointOfSale: 1,
      },
    });
  }

  private async getOrDefaultWarehouse(tx: Prisma.TransactionClient) {
    const businessId = this.tenantContext.getBusinessId();
    const existing = await tx.warehouse.findFirst({
      where: { businessId, isDefault: true, isActive: true },
    });
    if (existing) return existing;

    return tx.warehouse.create({
      data: {
        businessId,
        code: 'MAIN',
        name: 'Depósito Principal',
        isDefault: true,
      },
    });
  }

  private async withArcaLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.arcaLocks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.arcaLocks.set(key, previous.then(() => current));

    await previous;
    const [pvStr, cbteStr] = key.split(':');
    const lockId = Number(pvStr) * 1000 + Number(cbteStr);
    let pgLocked = false;

    try {
      if (Number.isFinite(lockId) && typeof this.prisma.$executeRaw === 'function') {
        try {
          await this.prisma.$executeRaw`SELECT pg_advisory_lock(${lockId}::bigint)`;
          pgLocked = true;
        } catch {
          // Fallback al lock en memoria si la conexión no soporta advisory locks
        }
      }
      return await fn();
    } finally {
      if (pgLocked) {
        await this.prisma
          .$executeRaw`SELECT pg_advisory_unlock(${lockId}::bigint)`
          .catch(() => {});
      }
      release();
    }
  }

  private documentFullInclude() {
    return {
      items: true,
      payments: true,
      arcaAuth: true,
      customer: {
        select: {
          id: true,
          businessName: true,
          docType: true,
          docNumber: true,
          ivaCondition: true,
          currentBalance: true,
        },
      },
      user: { select: { id: true, fullName: true, username: true } },
      relatedDocument: {
        select: { id: true, type: true, pointOfSale: true, number: true },
      },
      adjustingDocs: {
        select: {
          id: true,
          type: true,
          pointOfSale: true,
          number: true,
          status: true,
          totalAmount: true,
          issueDate: true,
        },
      },
    } as const;
  }

  private async getDocumentFull(id: string) {
    const doc = await this.prisma.document.findUnique({
      where: { id },
      include: this.documentFullInclude(),
    });
    if (!doc) {
      throw new NotFoundException('Comprobante no encontrado.');
    }
    return doc;
  }
}

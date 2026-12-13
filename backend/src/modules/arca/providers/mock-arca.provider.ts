import { BadRequestException, Injectable } from '@nestjs/common';
import {
  ArcaEnvironment,
  DocIdentityType,
  IvaCondition,
} from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type {
  ArcaAuthorizeInput,
  ArcaAuthorizeResult,
  ArcaHealthStatus,
  ArcaTaxpayerInfo,
  ArcaVoucherQueryResult,
  IArcaProvider,
} from '../interfaces/arca.interface.js';
import { isValidCuit } from '../mappers/arca-fiscal.mapper.js';

@Injectable()
export class MockArcaProvider implements IArcaProvider {
  constructor(private readonly prisma: PrismaService) {}

  async getLastAuthorizedNumber(
    environment: ArcaEnvironment,
    pointOfSale: number,
    cbteTipo: number,
  ): Promise<number> {
    const agg = await this.prisma.arcaAuthorization.aggregate({
      where: {
        environment,
        pointOfSale,
        cbteTipo,
        cae: { not: null },
      },
      _max: { cbteNro: true },
    });

    return agg._max.cbteNro ?? 0;
  }

  async authorizeVoucher(
    input: ArcaAuthorizeInput,
  ): Promise<ArcaAuthorizeResult> {
    const cae = this.generateMockCae(
      input.pointOfSale,
      input.cbteTipo,
      input.cbteNro,
    );
    const caeExpirationDate = new Date(
      input.issueDate.getTime() + 10 * 24 * 60 * 60 * 1000,
    );

    const requestPayload = {
      mode: 'MOCK',
      FeCabReq: {
        CantReg: 1,
        PtoVta: input.pointOfSale,
        CbteTipo: input.cbteTipo,
      },
      FeDetReq: {
        Concepto: input.concept,
        DocTipo: input.docTipo,
        DocNro: input.docNro,
        CbteDesde: input.cbteNro,
        CbteHasta: input.cbteNro,
        CbteFch: input.issueDate.toISOString().slice(0, 10).replace(/-/g, ''),
        ImpTotal: input.impTotal,
        ImpNeto: input.impNeto,
        ImpIVA: input.impIva,
        CondicionIVAReceptorId: input.condicionIvaReceptorId,
        Iva: input.ivaItems,
        CbtesAsoc: input.associatedVouchers ?? [],
      },
    };

    const responsePayload = {
      mode: 'MOCK',
      Resultado: 'A',
      CAE: cae,
      CAEFchVto: caeExpirationDate.toISOString().slice(0, 10).replace(/-/g, ''),
      CbteDesde: input.cbteNro,
      CbteHasta: input.cbteNro,
    };

    return {
      approved: true,
      cbteNro: input.cbteNro,
      cae,
      caeExpirationDate,
      observations: [],
      requestPayload,
      responsePayload,
    };
  }

  async queryVoucher(
    environment: ArcaEnvironment,
    pointOfSale: number,
    cbteTipo: number,
    cbteNro: number,
  ): Promise<ArcaVoucherQueryResult> {
    const existing = await this.prisma.arcaAuthorization.findFirst({
      where: {
        environment,
        pointOfSale,
        cbteTipo,
        cbteNro,
        cae: { not: null },
      },
      include: { document: { select: { totalAmount: true } } },
    });

    if (!existing || !existing.cae) {
      return { found: false };
    }

    return {
      found: true,
      cae: existing.cae,
      caeExpirationDate: existing.caeExpirationDate ?? undefined,
      impTotal: Number(existing.document.totalAmount),
      raw: { source: 'MOCK_DB_LOOKUP' },
    };
  }

  async getTaxpayerByCuit(
    _environment: ArcaEnvironment,
    rawCuit: string,
  ): Promise<ArcaTaxpayerInfo> {
    const cuit = rawCuit.replace(/\D/g, '');
    if (!isValidCuit(cuit)) {
      throw new BadRequestException(
        'El CUIT ingresado no tiene un formato o dígito verificador válido.',
      );
    }

    const isCompany = cuit.startsWith('30') || cuit.startsWith('33');
    return {
      cuit,
      businessName: isCompany
        ? `CONSTRUCTORA DEMO ${cuit.slice(-4)} S.R.L.`
        : `CONTRIBUYENTE DEMO ${cuit.slice(-4)}`,
      docType: DocIdentityType.CUIT,
      ivaCondition: isCompany
        ? IvaCondition.RESPONSABLE_INSCRIPTO
        : IvaCondition.MONOTRIBUTISTA,
      fiscalAddress: 'Av. Rivadavia 4520, Ciudad Autónoma de Buenos Aires',
      active: true,
      source: 'MOCK',
    };
  }

  async checkHealth(environment: ArcaEnvironment): Promise<ArcaHealthStatus> {
    return {
      environment,
      connected: true,
      message:
        'Modo MOCK activo: emisión simulada de CAE, QR y Padrón sin certificados.',
      checkedAt: new Date().toISOString(),
    };
  }

  private generateMockCae(
    pointOfSale: number,
    cbteTipo: number,
    cbteNro: number,
  ): string {
    const nowPart = String(Date.now()).slice(-6);
    const pv = String(pointOfSale).padStart(2, '0').slice(-2);
    const tipo = String(cbteTipo).padStart(2, '0').slice(-2);
    const nro = String(cbteNro).padStart(4, '0').slice(-4);
    return `${pv}${tipo}${nowPart}${nro}`;
  }
}

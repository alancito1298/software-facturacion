import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ArcaEnvironment } from '@prisma/client';
import { XMLParser } from 'fast-xml-parser';
import type {
  ArcaAuthorizeInput,
  ArcaAuthorizeResult,
  ArcaVoucherQueryResult,
} from '../interfaces/arca.interface.js';
import type { ArcaCredentials } from './wsaa.service.js';

const WSFE_URLS: Record<Exclude<ArcaEnvironment, 'MOCK'>, string> = {
  HOMOLOGACION: 'https://wswhomo.afip.gov.ar/wsfev1/service.asmx',
  PRODUCCION: 'https://servicios1.afip.gov.ar/wsfev1/service.asmx',
};

const WSFE_NS = 'http://ar.gov.afip.dif.FEV1/';

@Injectable()
export class WsfeService {
  private readonly xmlParser = new XMLParser({
    ignoreAttributes: false,
    removeNSPrefix: true,
    parseTagValue: false,
  });

  async checkDummy(environment: Exclude<ArcaEnvironment, 'MOCK'>) {
    const body = `<FEDummy xmlns="${WSFE_NS}" />`;
    const parsed = await this.callSoap(environment, 'FEDummy', body);
    const result = parsed?.FEDummyResponse?.FEDummyResult;
    return {
      appServer: String(result?.AppServer ?? 'UNKNOWN'),
      dbServer: String(result?.DbServer ?? 'UNKNOWN'),
      authServer: String(result?.AuthServer ?? 'UNKNOWN'),
      ok:
        result?.AppServer === 'OK' &&
        result?.DbServer === 'OK' &&
        result?.AuthServer === 'OK',
    };
  }

  async getLastAuthorizedNumber(
    environment: Exclude<ArcaEnvironment, 'MOCK'>,
    creds: ArcaCredentials,
    pointOfSale: number,
    cbteTipo: number,
  ): Promise<number> {
    const body = `<FECompUltimoAutorizado xmlns="${WSFE_NS}">
      ${this.buildAuthXml(creds)}
      <PtoVta>${pointOfSale}</PtoVta>
      <CbteTipo>${cbteTipo}</CbteTipo>
    </FECompUltimoAutorizado>`;

    const parsed = await this.callSoap(
      environment,
      'FECompUltimoAutorizado',
      body,
    );
    const res =
      parsed?.FECompUltimoAutorizadoResponse?.FECompUltimoAutorizadoResult;
    this.throwIfErrors(res?.Errors);
    return Number(res?.CbteNro ?? 0);
  }

  async authorizeVoucher(
    environment: Exclude<ArcaEnvironment, 'MOCK'>,
    creds: ArcaCredentials,
    input: ArcaAuthorizeInput,
  ): Promise<ArcaAuthorizeResult> {
    const requestXml = this.buildFeCaeSolicitarBody(creds, input);
    const parsed = await this.callSoap(
      environment,
      'FECAESolicitar',
      requestXml,
    );

    const result = parsed?.FECAESolicitarResponse?.FECAESolicitarResult;
    const detRaw = result?.FeDetResp?.FECAEDetResponse;
    const det = Array.isArray(detRaw) ? detRaw[0] : detRaw;

    const observations = [
      ...this.extractMessages(result?.Errors?.Err),
      ...this.extractMessages(det?.Observaciones?.Obs),
    ];

    const approved = det?.Resultado === 'A' && Boolean(det?.CAE);
    const cae = det?.CAE ? String(det.CAE) : undefined;
    const caeExpirationDate = det?.CAEFchVto
      ? this.parseAfipDate(String(det.CAEFchVto))
      : undefined;

    return {
      approved,
      cbteNro: input.cbteNro,
      cae,
      caeExpirationDate,
      observations,
      requestPayload: {
        environment,
        pointOfSale: input.pointOfSale,
        cbteTipo: input.cbteTipo,
        cbteNro: input.cbteNro,
        docTipo: input.docTipo,
        docNro: input.docNro,
        condicionIvaReceptorId: input.condicionIvaReceptorId,
        impTotal: input.impTotal,
        impNeto: input.impNeto,
        impIva: input.impIva,
        ivaItems: input.ivaItems,
        associatedVouchers: input.associatedVouchers ?? [],
      },
      responsePayload: (result ?? {}) as Record<string, unknown>,
    };
  }

  async queryVoucher(
    environment: Exclude<ArcaEnvironment, 'MOCK'>,
    creds: ArcaCredentials,
    pointOfSale: number,
    cbteTipo: number,
    cbteNro: number,
  ): Promise<ArcaVoucherQueryResult> {
    const body = `<FECompConsultar xmlns="${WSFE_NS}">
      ${this.buildAuthXml(creds)}
      <FeCompConsReq>
        <CbteTipo>${cbteTipo}</CbteTipo>
        <CbteNro>${cbteNro}</CbteNro>
        <PtoVta>${pointOfSale}</PtoVta>
      </FeCompConsReq>
    </FECompConsultar>`;

    const parsed = await this.callSoap(environment, 'FECompConsultar', body);
    const res = parsed?.FECompConsultarResponse?.FECompConsultarResult;
    const data = res?.ResultGet;

    if (!data || !data.CodAutorizacion) {
      return { found: false, raw: (res ?? {}) as Record<string, unknown> };
    }

    return {
      found: true,
      cae: String(data.CodAutorizacion),
      caeExpirationDate: data.FchVto
        ? this.parseAfipDate(String(data.FchVto))
        : undefined,
      impTotal: Number(data.ImpTotal ?? 0),
      raw: data as Record<string, unknown>,
    };
  }

  buildFeCaeSolicitarBody(
    creds: ArcaCredentials,
    input: ArcaAuthorizeInput,
  ): string {
    const cbteFch = this.formatAfipDate(input.issueDate);
    const ivaXml =
      input.ivaItems.length > 0
        ? `<Iva>${input.ivaItems
            .map(
              (item) => `<AlicIva>
              <Id>${item.id}</Id>
              <BaseImp>${item.baseImp.toFixed(2)}</BaseImp>
              <Importe>${item.importe.toFixed(2)}</Importe>
            </AlicIva>`,
            )
            .join('')}</Iva>`
        : '';

    const cbtesAsocXml =
      input.associatedVouchers && input.associatedVouchers.length > 0
        ? `<CbtesAsoc>${input.associatedVouchers
            .map(
              (v) => `<CbteAsoc>
              <Tipo>${v.tipo}</Tipo>
              <PtoVta>${v.ptoVta}</PtoVta>
              <Nro>${v.nro}</Nro>
              ${v.cuit ? `<Cuit>${v.cuit.replace(/\D/g, '')}</Cuit>` : ''}
            </CbteAsoc>`,
            )
            .join('')}</CbtesAsoc>`
        : '';

    return `<FECAESolicitar xmlns="${WSFE_NS}">
      ${this.buildAuthXml(creds)}
      <FeCAEReq>
        <FeCabReq>
          <CantReg>1</CantReg>
          <PtoVta>${input.pointOfSale}</PtoVta>
          <CbteTipo>${input.cbteTipo}</CbteTipo>
        </FeCabReq>
        <FeDetReq>
          <FECAEDetRequest>
            <Concepto>${input.concept}</Concepto>
            <DocTipo>${input.docTipo}</DocTipo>
            <DocNro>${input.docNro}</DocNro>
            <CbteDesde>${input.cbteNro}</CbteDesde>
            <CbteHasta>${input.cbteNro}</CbteHasta>
            <CbteFch>${cbteFch}</CbteFch>
            <ImpTotal>${input.impTotal.toFixed(2)}</ImpTotal>
            <ImpTotConc>0.00</ImpTotConc>
            <ImpNeto>${input.impNeto.toFixed(2)}</ImpNeto>
            <ImpOpEx>0.00</ImpOpEx>
            <ImpTrib>0.00</ImpTrib>
            <ImpIVA>${input.impIva.toFixed(2)}</ImpIVA>
            <MonId>PES</MonId>
            <MonCotiz>1</MonCotiz>
            <CondicionIVAReceptorId>${input.condicionIvaReceptorId}</CondicionIVAReceptorId>
            ${cbtesAsocXml}
            ${ivaXml}
          </FECAEDetRequest>
        </FeDetReq>
      </FeCAEReq>
    </FECAESolicitar>`;
  }

  private buildAuthXml(creds: ArcaCredentials): string {
    return `<Auth>
      <Token>${this.escapeXml(creds.token)}</Token>
      <Sign>${this.escapeXml(creds.sign)}</Sign>
      <Cuit>${creds.cuit}</Cuit>
    </Auth>`;
  }

  private async callSoap(
    environment: Exclude<ArcaEnvironment, 'MOCK'>,
    action: string,
    bodyXml: string,
  ) {
    const envelope = `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    ${bodyXml}
  </soap:Body>
</soap:Envelope>`;

    const response = await fetch(WSFE_URLS[environment], {
      method: 'POST',
      headers: {
        'Content-Type': 'text/xml; charset=utf-8',
        SOAPAction: `"${WSFE_NS}${action}"`,
      },
      body: envelope,
      signal: AbortSignal.timeout(25_000),
    });

    const xmlText = await response.text();
    const parsed = this.xmlParser.parse(xmlText);
    const body = parsed?.Envelope?.Body;

    if (body?.Fault) {
      throw new ServiceUnavailableException(
        `WSFEv1 ARCA Fault: ${body.Fault.faultstring ?? 'Error SOAP'}`,
      );
    }

    return body;
  }

  private extractMessages(
    raw: unknown,
  ): Array<{ code: number; message: string }> {
    if (!raw) return [];
    const list = Array.isArray(raw) ? raw : [raw];
    return list
      .filter((item): item is Record<string, unknown> => Boolean(item))
      .map((item) => ({
        code: Number(item.Code ?? 0),
        message: String(item.Msg ?? ''),
      }));
  }

  private throwIfErrors(errorsNode: unknown) {
    const errs = this.extractMessages(
      (errorsNode as { Err?: unknown } | undefined)?.Err,
    );
    if (errs.length > 0) {
      throw new ServiceUnavailableException(
        `WSFEv1 ARCA: ${errs.map((e) => `[${e.code}] ${e.message}`).join(' | ')}`,
      );
    }
  }

  private formatAfipDate(date: Date): string {
    return date.toISOString().slice(0, 10).replace(/-/g, '');
  }

  private parseAfipDate(yyyymmdd: string): Date {
    const clean = yyyymmdd.replace(/\D/g, '');
    if (clean.length === 8) {
      return new Date(
        `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}T23:59:59Z`,
      );
    }
    return new Date();
  }

  private escapeXml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
}

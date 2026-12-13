import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ArcaEnvironment,
  DocIdentityType,
  IvaCondition,
} from '@prisma/client';
import { XMLParser } from 'fast-xml-parser';
import type { ArcaTaxpayerInfo } from '../interfaces/arca.interface.js';
import { isValidCuit } from '../mappers/arca-fiscal.mapper.js';
import type { ArcaCredentials } from './wsaa.service.js';

const PADRON_URLS: Record<Exclude<ArcaEnvironment, 'MOCK'>, string> = {
  HOMOLOGACION:
    'https://awshomo.afip.gov.ar/sr-padron/webservices/personaServiceA5',
  PRODUCCION:
    'https://aws.afip.gov.ar/sr-padron/webservices/personaServiceA5',
};

@Injectable()
export class PadronService {
  private readonly xmlParser = new XMLParser({
    ignoreAttributes: false,
    removeNSPrefix: true,
    parseTagValue: false,
  });

  async getTaxpayerByCuit(
    environment: Exclude<ArcaEnvironment, 'MOCK'>,
    creds: ArcaCredentials,
    rawCuit: string,
  ): Promise<ArcaTaxpayerInfo> {
    const cuit = rawCuit.replace(/\D/g, '');
    if (!isValidCuit(cuit)) {
      throw new BadRequestException(
        'El CUIT ingresado no tiene un dígito verificador válido.',
      );
    }

    const soapEnvelope = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:a5="http://a5.soap.ws.server.puc.sr/">
  <soapenv:Header/>
  <soapenv:Body>
    <a5:getPersona_v2>
      <token>${this.escapeXml(creds.token)}</token>
      <sign>${this.escapeXml(creds.sign)}</sign>
      <cuitRepresentada>${creds.cuit}</cuitRepresentada>
      <idPersona>${cuit}</idPersona>
    </a5:getPersona_v2>
  </soapenv:Body>
</soapenv:Envelope>`;

    const response = await fetch(PADRON_URLS[environment], {
      method: 'POST',
      headers: {
        'Content-Type': 'text/xml; charset=utf-8',
        SOAPAction: '""',
      },
      body: soapEnvelope,
      signal: AbortSignal.timeout(20_000),
    });

    const xmlText = await response.text();
    const parsed = this.xmlParser.parse(xmlText);
    const body = parsed?.Envelope?.Body;

    if (body?.Fault) {
      throw new ServiceUnavailableException(
        `Padrón ARCA A5: ${body.Fault.faultstring ?? 'Error consultando contribuyente'}`,
      );
    }

    const personaReturn = body?.getPersona_v2Response?.personaReturn;
    if (!personaReturn || personaReturn.errorConstancia) {
      throw new NotFoundException(
        `No se encontraron datos en Padrón ARCA para el CUIT ${cuit}.`,
      );
    }

    return this.mapPersonaReturn(cuit, personaReturn);
  }

  mapPersonaReturn(
    cuit: string,
    personaReturn: Record<string, unknown>,
  ): ArcaTaxpayerInfo {
    const dg = (personaReturn.datosGenerales ?? {}) as Record<string, unknown>;
    const rg = (personaReturn.datosRegimenGeneral ?? {}) as Record<
      string,
      unknown
    >;
    const mono = personaReturn.datosMonotributo as
      | Record<string, unknown>
      | undefined;

    const businessName = dg.razonSocial
      ? String(dg.razonSocial).trim()
      : [dg.apellido, dg.nombre].filter(Boolean).join(' ').trim() ||
        `CUIT ${cuit}`;

    const dom = (dg.domicilioFiscal ?? {}) as Record<string, unknown>;
    const fiscalAddress = [
      dom.direccion,
      dom.localidad,
      dom.descripcionProvincia,
    ]
      .filter(Boolean)
      .join(', ');

    const impuestosRaw = rg.impuesto;
    const impuestos = Array.isArray(impuestosRaw)
      ? impuestosRaw
      : impuestosRaw
        ? [impuestosRaw]
        : [];
    const impuestoIds = new Set(
      impuestos.map((i: Record<string, unknown>) => Number(i.idImpuesto)),
    );

    let ivaCondition: IvaCondition = IvaCondition.CONSUMIDOR_FINAL;
    if (impuestoIds.has(30)) {
      ivaCondition = IvaCondition.RESPONSABLE_INSCRIPTO;
    } else if (impuestoIds.has(32)) {
      ivaCondition = IvaCondition.EXENTO;
    } else if (mono || impuestoIds.has(20)) {
      ivaCondition = IvaCondition.MONOTRIBUTISTA;
    }

    return {
      cuit,
      businessName,
      docType: DocIdentityType.CUIT,
      ivaCondition,
      fiscalAddress,
      active: String(dg.estadoClave ?? 'ACTIVO') === 'ACTIVO',
      source: 'ARCA_PADRON_A5',
    };
  }

  private escapeXml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
}

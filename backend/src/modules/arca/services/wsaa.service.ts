import {
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ArcaEnvironment, ArcaServiceName } from '@prisma/client';
import { XMLParser } from 'fast-xml-parser';
import { readFile } from 'node:fs/promises';
import forge from 'node-forge';
import { TenantContextService } from '../../../common/tenant/tenant-context.service.js';
import { decryptSecretIfNeeded } from '../../../common/utils/crypto.util.js';
import { PrismaService } from '../../../prisma/prisma.service.js';

export interface ArcaCredentials {
  token: string;
  sign: string;
  cuit: string;
  expirationTime: Date;
}

const WSAA_URLS: Record<
  Exclude<ArcaEnvironment, 'MOCK'>,
  string
> = {
  HOMOLOGACION: 'https://wsaahomo.afip.gov.ar/ws/services/LoginCms',
  PRODUCCION: 'https://wsaa.afip.gov.ar/ws/services/LoginCms',
};

const SERVICE_ID_MAP: Record<ArcaServiceName, string> = {
  WSFE: 'wsfe',
  WS_SR_PADRON_A5: 'ws_sr_padron_a5',
};

@Injectable()
export class WsaaService {
  private readonly xmlParser = new XMLParser({
    ignoreAttributes: false,
    removeNSPrefix: true,
    parseTagValue: false,
  });

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantContext: TenantContextService,
  ) {}

  /**
   * Devuelve un Ticket de Acceso (token + sign) válido desde PostgreSQL o autentica contra WSAA.
   */
  async getAccessTicket(
    environment: Exclude<ArcaEnvironment, 'MOCK'>,
    service: ArcaServiceName,
    profileId?: string,
  ): Promise<ArcaCredentials> {
    const businessId = this.tenantContext.getOptionalBusinessId();
    const config = profileId
      ? await this.prisma.fiscalConfig.findUnique({ where: { id: profileId } })
      : ((await this.prisma.fiscalConfig.findFirst({
          where: { isActive: true, ...(businessId ? { businessId } : {}) },
          orderBy: { updatedAt: 'desc' },
        })) ??
        (await this.prisma.fiscalConfig.findFirst({
          where: businessId ? { businessId } : undefined,
          orderBy: { createdAt: 'asc' },
        })));

    const hasDbCert = Boolean(config?.certPem && config?.encryptedKeyPem);
    const hasDiskCert = Boolean(config?.certPath && config?.keyPath);

    if (!config || (!hasDbCert && !hasDiskCert)) {
      throw new ServiceUnavailableException(
        'No hay certificados digitales ARCA (.crt / .key) configurados. Cargalos en el Panel AFIP antes de usar Homologación o Producción.',
      );
    }

    const cuit = config.cuit.replace(/\D/g, '');
    const marginMs = 10 * 60 * 1000; // Renueva 10 minutos antes del vencimiento
    const cached = await this.prisma.arcaAuthToken.findUnique({
      where: {
        cuit_environment_service: { cuit, environment, service },
      },
    });

    if (cached && cached.expirationTime.getTime() > Date.now() + marginMs) {
      return {
        token: cached.token,
        sign: cached.sign,
        cuit,
        expirationTime: cached.expirationTime,
      };
    }

    let certPem: string;
    let rawKeyContent: string;

    if (hasDbCert) {
      certPem = config.certPem!;
      rawKeyContent = config.encryptedKeyPem!;
    } else {
      [certPem, rawKeyContent] = await Promise.all([
        readFile(config.certPath!, 'utf8'),
        readFile(config.keyPath!, 'utf8'),
      ]);
    }

    const keyPem = decryptSecretIfNeeded(rawKeyContent);

    const traXml = this.buildLoginTicketRequestXml(SERVICE_ID_MAP[service]);
    const cmsBase64 = this.signTraToCmsBase64(traXml, certPem, keyPem);
    const ta = await this.callWsaaLoginCms(WSAA_URLS[environment], cmsBase64);

    await this.prisma.arcaAuthToken.upsert({
      where: {
        cuit_environment_service: { cuit, environment, service },
      },
      update: {
        token: ta.token,
        sign: ta.sign,
        generationTime: ta.generationTime,
        expirationTime: ta.expirationTime,
      },
      create: {
        cuit,
        environment,
        service,
        token: ta.token,
        sign: ta.sign,
        generationTime: ta.generationTime,
        expirationTime: ta.expirationTime,
      },
    });

    return {
      token: ta.token,
      sign: ta.sign,
      cuit,
      expirationTime: ta.expirationTime,
    };
  }

  buildLoginTicketRequestXml(serviceId: string, now = new Date()): string {
    const uniqueId = Math.floor(now.getTime() / 1000);
    const generationTime = new Date(now.getTime() - 10 * 60 * 1000).toISOString();
    const expirationTime = new Date(now.getTime() + 10 * 60 * 1000).toISOString();

    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<loginTicketRequest version="1.0">',
      '  <header>',
      `    <uniqueId>${uniqueId}</uniqueId>`,
      `    <generationTime>${generationTime}</generationTime>`,
      `    <expirationTime>${expirationTime}</expirationTime>`,
      '  </header>',
      `  <service>${serviceId}</service>`,
      '</loginTicketRequest>',
    ].join('\n');
  }

  signTraToCmsBase64(
    traXml: string,
    certPem: string,
    keyPem: string,
  ): string {
    const cert = forge.pki.certificateFromPem(certPem);
    const privateKey = forge.pki.privateKeyFromPem(keyPem);

    const p7 = forge.pkcs7.createSignedData();
    p7.content = forge.util.createBuffer(traXml, 'utf8');
    p7.addCertificate(cert);
    p7.addSigner({
      key: privateKey,
      certificate: cert,
      digestAlgorithm: forge.pki.oids.sha256,
      authenticatedAttributes: [
        {
          type: forge.pki.oids.contentType,
          value: forge.pki.oids.data,
        },
        {
          type: forge.pki.oids.messageDigest,
        },
        {
          type: forge.pki.oids.signingTime,
          value: new Date() as unknown as string,
        },
      ],
    });
    p7.sign();

    const derBytes = forge.asn1.toDer(p7.toAsn1()).getBytes();
    return forge.util.encode64(derBytes);
  }

  private async callWsaaLoginCms(url: string, cmsBase64: string) {
    const soapEnvelope = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:wsaa="http://wsaa.view.sua.dvadac.desein.afip.gov">
  <soapenv:Header/>
  <soapenv:Body>
    <wsaa:loginCms>
      <wsaa:in0>${cmsBase64}</wsaa:in0>
    </wsaa:loginCms>
  </soapenv:Body>
</soapenv:Envelope>`;

    const response = await fetch(url, {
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
      const faultString =
        body.Fault.faultstring ?? 'Error desconocido en WSAA de ARCA';
      throw new ServiceUnavailableException(`WSAA ARCA: ${faultString}`);
    }

    const innerXml = body?.loginCmsResponse?.loginCmsReturn;
    if (!innerXml || typeof innerXml !== 'string') {
      throw new ServiceUnavailableException(
        'Respuesta inesperada de WSAA ARCA al solicitar Ticket de Acceso.',
      );
    }

    const taParsed = this.xmlParser.parse(innerXml);
    const header = taParsed?.loginTicketResponse?.header;
    const credentials = taParsed?.loginTicketResponse?.credentials;

    if (!credentials?.token || !credentials?.sign) {
      throw new ServiceUnavailableException(
        'WSAA ARCA no devolvió token y sign válidos.',
      );
    }

    return {
      token: String(credentials.token),
      sign: String(credentials.sign),
      generationTime: new Date(header?.generationTime ?? Date.now()),
      expirationTime: new Date(
        header?.expirationTime ?? Date.now() + 11 * 60 * 60 * 1000,
      ),
    };
  }
}

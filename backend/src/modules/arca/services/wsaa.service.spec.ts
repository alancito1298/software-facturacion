import forge from 'node-forge';
import { describe, expect, it } from 'vitest';
import { WsaaService } from './wsaa.service.js';

describe('WsaaService', () => {
  const service = new WsaaService({} as never);

  it('arma XML de TRA válido para el servicio wsfe', () => {
    const xml = service.buildLoginTicketRequestXml(
      'wsfe',
      new Date('2026-12-13T15:00:00Z'),
    );

    expect(xml).toContain('<loginTicketRequest version="1.0">');
    expect(xml).toContain('<service>wsfe</service>');
    expect(xml).toContain('<generationTime>2026-12-13T14:50:00.000Z</generationTime>');
    expect(xml).toContain('<expirationTime>2026-12-13T15:10:00.000Z</expirationTime>');
  });

  it('firma TRA en formato CMS PKCS#7 Base64 con certificado X.509 y clave privada', () => {
    const keys = forge.pki.rsa.generateKeyPair(1024);
    const cert = forge.pki.createCertificate();
    cert.publicKey = keys.publicKey;
    cert.serialNumber = '01';
    cert.validity.notBefore = new Date();
    cert.validity.notAfter = new Date(Date.now() + 86_400_000);
    cert.setSubject([{ name: 'commonName', value: 'ferreteria-test' }]);
    cert.setIssuer([{ name: 'commonName', value: 'ferreteria-test' }]);
    cert.sign(keys.privateKey, forge.md.sha256.create());

    const certPem = forge.pki.certificateToPem(cert);
    const keyPem = forge.pki.privateKeyToPem(keys.privateKey);
    const traXml = service.buildLoginTicketRequestXml('wsfe');

    const cmsBase64 = service.signTraToCmsBase64(traXml, certPem, keyPem);
    expect(cmsBase64.length).toBeGreaterThan(200);

    const der = forge.util.decode64(cmsBase64);
    const asn1 = forge.asn1.fromDer(der);
    const p7 = forge.pkcs7.messageFromAsn1(asn1);
    expect(p7).toBeTruthy();
  });
});

import { ArcaEnvironment } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { WsfeService } from './wsfe.service.js';

describe('WsfeService', () => {
  const service = new WsfeService();
  const creds = {
    token: 'tok-demo',
    sign: 'sign-demo',
    cuit: '20111111112',
    expirationTime: new Date(),
  };

  it('arma FECAESolicitar con IVA discriminado y CondicionIVAReceptorId para Factura A', () => {
    const xml = service.buildFeCaeSolicitarBody(creds, {
      environment: ArcaEnvironment.HOMOLOGACION,
      emitterCuit: '20111111112',
      pointOfSale: 1,
      cbteTipo: 1,
      cbteNro: 15,
      issueDate: new Date('2026-12-13T12:00:00Z'),
      concept: 1,
      docTipo: 80,
      docNro: 30709123456,
      condicionIvaReceptorId: 1,
      impTotal: 12100,
      impNeto: 10000,
      impIva: 2100,
      ivaItems: [{ id: 5, baseImp: 10000, importe: 2100 }],
    });

    expect(xml).toContain('<CbteTipo>1</CbteTipo>');
    expect(xml).toContain('<CondicionIVAReceptorId>1</CondicionIVAReceptorId>');
    expect(xml).toContain('<AlicIva>');
    expect(xml).toContain('<BaseImp>10000.00</BaseImp>');
    expect(xml).toContain('<Importe>2100.00</Importe>');
  });

  it('omite el nodo Iva para Factura C e incluye CbtesAsoc para Nota de Crédito', () => {
    const xml = service.buildFeCaeSolicitarBody(creds, {
      environment: ArcaEnvironment.HOMOLOGACION,
      emitterCuit: '20111111112',
      pointOfSale: 1,
      cbteTipo: 13,
      cbteNro: 2,
      issueDate: new Date('2026-12-13T12:00:00Z'),
      concept: 1,
      docTipo: 99,
      docNro: 0,
      condicionIvaReceptorId: 5,
      impTotal: 5000,
      impNeto: 5000,
      impIva: 0,
      ivaItems: [],
      associatedVouchers: [{ tipo: 11, ptoVta: 1, nro: 9, cuit: '20111111112' }],
    });

    expect(xml).not.toContain('<Iva>');
    expect(xml).toContain('<CbtesAsoc>');
    expect(xml).toContain('<Tipo>11</Tipo>');
    expect(xml).toContain('<Nro>9</Nro>');
  });
});

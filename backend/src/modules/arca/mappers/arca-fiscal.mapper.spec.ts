import {
  DocumentType,
  EmitterIvaCondition,
  IvaCondition,
} from '@prisma/client';
import { describe, expect, it } from 'vitest';
import {
  isValidCuit,
  resolveCreditNoteType,
  resolveInvoiceDocumentType,
} from './arca-fiscal.mapper.js';
import { ArcaQrService } from '../services/qr.service.js';

describe('ArcaFiscalMapper & ArcaQrService', () => {
  it('resuelve Factura A/B/C según condición fiscal del comercio y cliente', () => {
    expect(
      resolveInvoiceDocumentType(
        EmitterIvaCondition.MONOTRIBUTISTA,
        IvaCondition.RESPONSABLE_INSCRIPTO,
      ),
    ).toBe(DocumentType.FACTURA_C);

    expect(
      resolveInvoiceDocumentType(
        EmitterIvaCondition.RESPONSABLE_INSCRIPTO,
        IvaCondition.RESPONSABLE_INSCRIPTO,
      ),
    ).toBe(DocumentType.FACTURA_A);

    // Ley 27.618 / RG 5003: RI -> Monotributista emite Factura A
    expect(
      resolveInvoiceDocumentType(
        EmitterIvaCondition.RESPONSABLE_INSCRIPTO,
        IvaCondition.MONOTRIBUTISTA,
      ),
    ).toBe(DocumentType.FACTURA_A);

    expect(
      resolveInvoiceDocumentType(
        EmitterIvaCondition.RESPONSABLE_INSCRIPTO,
        IvaCondition.CONSUMIDOR_FINAL,
      ),
    ).toBe(DocumentType.FACTURA_B);
  });

  it('mapea correctamente notas de crédito fiscales e internas', () => {
    expect(resolveCreditNoteType(DocumentType.FACTURA_A)).toBe(
      DocumentType.NOTA_CREDITO_A,
    );
    expect(resolveCreditNoteType(DocumentType.FACTURA_B)).toBe(
      DocumentType.NOTA_CREDITO_B,
    );
    expect(resolveCreditNoteType(DocumentType.FACTURA_C)).toBe(
      DocumentType.NOTA_CREDITO_C,
    );
    expect(resolveCreditNoteType(DocumentType.REMITO)).toBe(
      DocumentType.NOTA_CREDITO_INTERNA,
    );
  });

  it('valida dígito verificador de CUIT argentino (módulo 11)', () => {
    expect(isValidCuit('20111111112')).toBe(true);
    expect(isValidCuit('30-71123456-9')).toBe(false);
    expect(isValidCuit('20111111119')).toBe(false);
  });

  it('genera payload oficial de 13 campos y URL ARCA QR en base64', () => {
    const qrService = new ArcaQrService();
    const { payload, url } = qrService.buildQrData({
      issueDate: new Date('2026-12-12T12:00:00Z'),
      emitterCuit: '20111111112',
      pointOfSale: 1,
      cbteTipo: 6,
      cbteNro: 42,
      totalAmount: 15250.5,
      customerDocType: 99,
      customerDocNumber: 0,
      cae: '74123456789012',
    });

    expect(payload.ver).toBe(1);
    expect(payload.fecha).toBe('2026-12-12');
    expect(payload.tipoCmp).toBe(6);
    expect(payload.nroCmp).toBe(42);
    expect(payload.moneda).toBe('PES');
    expect(url.startsWith('https://www.arca.gob.ar/fe/qr/?p=')).toBe(true);

    const decoded = JSON.parse(
      Buffer.from(url.split('?p=')[1], 'base64').toString('utf8'),
    );
    expect(decoded).toEqual(payload);
  });
});

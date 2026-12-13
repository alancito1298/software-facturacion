import { DocumentType, IvaCondition } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { DocumentPdfService } from './document-pdf.service.js';

describe('DocumentPdfService', () => {
  const service = new DocumentPdfService();

  const samplePayload = {
    emitter: {
      cuit: '20111111112',
      businessName: 'Ferretería Demo S.R.L.',
      tradeName: 'Ferretería Central',
      ivaCondition: 'RESPONSABLE_INSCRIPTO',
      grossIncomeNumber: '901-123456-7',
      activityStartDate: '2020-03-01',
      fiscalAddress: 'Av. San Martín 1234, CABA',
    },
    document: {
      id: 'doc-12345678',
      type: DocumentType.FACTURA_B,
      status: 'AUTORIZADO',
      pointOfSale: 1,
      number: 42,
      issueDate: '2026-12-13T15:00:00Z',
      customerName: 'Consumidor Final',
      customerDocType: 'SIN_IDENTIFICAR',
      customerDocNum: null,
      customerIvaCond: IvaCondition.CONSUMIDOR_FINAL,
      customerAddress: null,
      subtotalNet: 10000,
      ivaTotal: 2100,
      totalAmount: 12100,
      notes: null,
      items: [
        {
          skuSnapshot: 'HER-001',
          nameSnapshot: 'Martillo Galponero Stanley 27mm',
          quantity: 1,
          unitPrice: 12100,
          ivaRate: 21,
          lineTotal: 12100,
        },
      ],
      payments: [{ method: 'EFECTIVO', amount: 12100 }],
      arcaAuth: {
        environment: 'MOCK',
        cbteTipo: 6,
        cae: '01061234560042',
        caeExpirationDate: '2026-12-23T23:59:59Z',
        qrUrl: 'https://www.arca.gob.ar/fe/qr/?p=eyJ2ZXIiOjF9',
      },
    },
  };

  it('genera PDF A4 y Ticket térmico (80mm y 58mm) con QR embebido', async () => {
    const a4 = await service.renderA4Pdf(samplePayload);
    const ticket80 = await service.renderThermalTicketPdf(samplePayload, 80);
    const ticket58 = await service.renderThermalTicketPdf(samplePayload, 58);

    expect(a4.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(ticket80.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(ticket58.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(a4.length).toBeGreaterThan(2000);
  });

  it('genera data URL PNG válido para el QR oficial ARCA', async () => {
    const dataUrl = await service.generateQrDataUrl(
      'https://www.arca.gob.ar/fe/qr/?p=eyJ2ZXIiOjF9',
    );
    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);
  });
});

import { Injectable } from '@nestjs/common';
import { DocumentType, IvaCondition } from '@prisma/client';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { DOCUMENT_TYPE_TO_CBTE_TIPO } from '../../arca/mappers/arca-fiscal.mapper.js';

export interface PrintableDocumentPayload {
  emitter: {
    cuit: string;
    businessName: string;
    tradeName: string | null;
    ivaCondition: string;
    grossIncomeNumber: string | null;
    activityStartDate: Date | string | null;
    fiscalAddress: string;
  };
  document: {
    id: string;
    type: DocumentType;
    status: string;
    pointOfSale: number;
    number: number | null;
    issueDate: Date | string;
    customerName: string;
    customerDocType: string;
    customerDocNum: string | null;
    customerIvaCond: IvaCondition;
    customerAddress: string | null;
    subtotalNet: unknown;
    ivaTotal: unknown;
    totalAmount: unknown;
    notes: string | null;
    items: Array<{
      skuSnapshot: string;
      nameSnapshot: string;
      quantity: number;
      unitPrice: unknown;
      ivaRate: unknown;
      lineTotal: unknown;
    }>;
    payments: Array<{
      method: string;
      amount: unknown;
    }>;
    arcaAuth: {
      environment: string;
      cbteTipo: number;
      cae: string | null;
      caeExpirationDate: Date | string | null;
      qrUrl: string | null;
    } | null;
  };
}

const MM_TO_PT = 2.83465;

@Injectable()
export class DocumentPdfService {
  async generateQrDataUrl(qrUrl: string): Promise<string> {
    return QRCode.toDataURL(qrUrl, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 220,
    });
  }

  async generateQrPngBuffer(qrUrl: string): Promise<Buffer> {
    return QRCode.toBuffer(qrUrl, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 220,
    });
  }

  async renderA4Pdf(data: PrintableDocumentPayload): Promise<Buffer> {
    const qrBuffer = data.document.arcaAuth?.qrUrl
      ? await this.generateQrPngBuffer(data.document.arcaAuth.qrUrl)
      : null;

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 36 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageWidth = doc.page.width - 72;
      const startX = 36;
      const headerTop = 36;
      const headerHeight = 108;

      // Marco encabezado fiscal
      doc.rect(startX, headerTop, pageWidth, headerHeight).stroke('#27272a');
      doc
        .moveTo(startX + pageWidth / 2, headerTop + 44)
        .lineTo(startX + pageWidth / 2, headerTop + headerHeight)
        .stroke('#27272a');

      // Recuadro central Letra + Código ARCA
      const letterBoxW = 48;
      const letterBoxX = startX + (pageWidth - letterBoxW) / 2;
      doc
        .rect(letterBoxX, headerTop, letterBoxW, 44)
        .fillAndStroke('#18181b', '#18181b');

      const { letter, codeLabel, title } = this.describeDocumentType(
        data.document.type,
      );
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(22)
        .text(letter, letterBoxX, headerTop + 7, {
          width: letterBoxW,
          align: 'center',
        });
      doc
        .fontSize(7)
        .font('Helvetica')
        .text(codeLabel, letterBoxX, headerTop + 31, {
          width: letterBoxW,
          align: 'center',
        });

      // Columna izquierda: Emisor
      doc.fillColor('#09090b');
      const leftWidth = pageWidth / 2 - 34;
      doc
        .font('Helvetica-Bold')
        .fontSize(13)
        .text(
          data.emitter.tradeName || data.emitter.businessName,
          startX + 10,
          headerTop + 10,
          { width: leftWidth },
        );
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .text(`Razón Social: ${data.emitter.businessName}`, startX + 10, headerTop + 32, {
          width: leftWidth,
        })
        .text(`Domicilio: ${data.emitter.fiscalAddress || '—'}`, {
          width: leftWidth,
        })
        .text(
          `Cond. IVA: ${data.emitter.ivaCondition.replace(/_/g, ' ')}`,
          { width: leftWidth },
        );

      // Columna derecha: Comprobante + Datos Fiscales
      const rightX = startX + pageWidth / 2 + 30;
      const rightWidth = pageWidth / 2 - 40;
      const formattedNumber = this.formatDocNumber(
        data.document.pointOfSale,
        data.document.number,
      );
      doc
        .font('Helvetica-Bold')
        .fontSize(12)
        .text(title, rightX, headerTop + 10, { width: rightWidth });
      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(`N° ${formattedNumber}`, rightX, headerTop + 28, {
          width: rightWidth,
        });
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .text(
          `Fecha emisión: ${this.formatDate(data.document.issueDate)}`,
          rightX,
          headerTop + 46,
          { width: rightWidth },
        )
        .text(`CUIT: ${this.formatCuit(data.emitter.cuit)}`, {
          width: rightWidth,
        })
        .text(`IIBB: ${data.emitter.grossIncomeNumber || '—'}`, {
          width: rightWidth,
        })
        .text(
          `Inicio Act.: ${
            data.emitter.activityStartDate
              ? this.formatDate(data.emitter.activityStartDate)
              : '—'
          }`,
          { width: rightWidth },
        );

      // Recuadro Cliente
      const customerTop = headerTop + headerHeight + 10;
      doc.rect(startX, customerTop, pageWidth, 54).stroke('#d4d4d8');
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .text(`Cliente: ${data.document.customerName}`, startX + 10, customerTop + 8);
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .text(
          `Documento: ${
            data.document.customerDocType === 'SIN_IDENTIFICAR'
              ? 'Consumidor Final'
              : `${data.document.customerDocType} ${this.formatCuit(data.document.customerDocNum)}`
          }   |   Cond. IVA: ${data.document.customerIvaCond.replace(/_/g, ' ')}`,
          startX + 10,
          customerTop + 23,
        )
        .text(
          `Domicilio: ${data.document.customerAddress || '—'}`,
          startX + 10,
          customerTop + 37,
        );

      // Tabla de ítems
      let y = customerTop + 68;
      doc.rect(startX, y, pageWidth, 20).fill('#f4f4f5');
      doc.fillColor('#18181b').font('Helvetica-Bold').fontSize(8.5);
      doc.text('SKU', startX + 6, y + 6, { width: 65 });
      doc.text('Descripción', startX + 74, y + 6, { width: 225 });
      doc.text('Cant.', startX + 302, y + 6, { width: 40, align: 'right' });
      doc.text('P. Unit.', startX + 346, y + 6, { width: 80, align: 'right' });
      doc.text('Subtotal', startX + 430, y + 6, { width: 88, align: 'right' });

      y += 24;
      doc.font('Helvetica').fontSize(8.5).fillColor('#09090b');

      for (const item of data.document.items) {
        if (y > 670) {
          doc.addPage();
          y = 40;
        }
        doc.text(item.skuSnapshot, startX + 6, y, { width: 65 });
        doc.text(item.nameSnapshot, startX + 74, y, { width: 225 });
        doc.text(String(item.quantity), startX + 302, y, {
          width: 40,
          align: 'right',
        });
        doc.text(this.formatARS(item.unitPrice), startX + 346, y, {
          width: 80,
          align: 'right',
        });
        doc.text(this.formatARS(item.lineTotal), startX + 430, y, {
          width: 88,
          align: 'right',
        });
        y += 18;
        doc
          .moveTo(startX, y - 3)
          .lineTo(startX + pageWidth, y - 3)
          .stroke('#e4e4e7');
      }

      // Totales
      const totalsTop = Math.max(y + 14, 595);
      doc.rect(startX + 300, totalsTop, pageWidth - 300, 70).stroke('#d4d4d8');
      doc.font('Helvetica').fontSize(9);

      if (Number(data.document.ivaTotal) > 0) {
        doc.text('Subtotal Neto:', startX + 310, totalsTop + 10);
        doc.text(this.formatARS(data.document.subtotalNet), startX + 410, totalsTop + 10, {
          width: 102,
          align: 'right',
        });
        doc.text('IVA:', startX + 310, totalsTop + 26);
        doc.text(this.formatARS(data.document.ivaTotal), startX + 410, totalsTop + 26, {
          width: 102,
          align: 'right',
        });
      }

      doc.font('Helvetica-Bold').fontSize(12);
      doc.text('TOTAL:', startX + 310, totalsTop + 44);
      doc.text(this.formatARS(data.document.totalAmount), startX + 400, totalsTop + 44, {
        width: 112,
        align: 'right',
      });

      // Medios de pago + leyenda Ley 27.618 (RI -> Monotributista Factura A)
      doc.font('Helvetica').fontSize(8).fillColor('#52525b');
      if (data.document.payments.length > 0) {
        doc.text(
          `Medios de pago: ${data.document.payments
            .map((p) => `${p.method.replace(/_/g, ' ')} (${this.formatARS(p.amount)})`)
            .join(' + ')}`,
          startX,
          totalsTop + 10,
          { width: 285 },
        );
      }

      if (
        data.document.type === DocumentType.FACTURA_A &&
        data.document.customerIvaCond === IvaCondition.MONOTRIBUTISTA
      ) {
        doc
          .fontSize(7.5)
          .text(
            'El crédito fiscal discriminado en el presente comprobante, sólo podrá ser computado a efectos del Régimen de Sostenimiento e Inclusión Fiscal para Pequeños Contribuyentes de la Ley N° 27.618.',
            startX,
            totalsTop + 34,
            { width: 285 },
          );
      }

      // Pie fiscal ARCA con QR oficial embebido
      const footerTop = 690;
      doc
        .moveTo(startX, footerTop)
        .lineTo(startX + pageWidth, footerTop)
        .stroke('#27272a');

      if (qrBuffer) {
        doc.image(qrBuffer, startX, footerTop + 8, { width: 88, height: 88 });
      }

      const caeX = qrBuffer ? startX + 102 : startX;
      doc.fillColor('#09090b');
      if (data.document.arcaAuth?.cae) {
        doc
          .font('Helvetica-Bold')
          .fontSize(10)
          .text('Comprobante Autorizado por ARCA', caeX, footerTop + 14);
        doc
          .font('Helvetica')
          .fontSize(9)
          .text(`CAE N°: ${data.document.arcaAuth.cae}`, caeX, footerTop + 32)
          .text(
            `Fecha Vto. CAE: ${
              data.document.arcaAuth.caeExpirationDate
                ? this.formatDate(data.document.arcaAuth.caeExpirationDate)
                : '—'
            }`,
            caeX,
            footerTop + 47,
          )
          .fontSize(7.5)
          .fillColor('#52525b')
          .text(
            `Ambiente: ${data.document.arcaAuth.environment} · Verificá este comprobante escaneando el código QR.`,
            caeX,
            footerTop + 66,
          );
      } else {
        doc
          .font('Helvetica')
          .fontSize(8.5)
          .fillColor('#52525b')
          .text(
            'Documento no válido como factura fiscal ARCA.',
            caeX,
            footerTop + 18,
          );
      }

      doc.end();
    });
  }

  async renderThermalTicketPdf(
    data: PrintableDocumentPayload,
    widthMm: 58 | 80 = 80,
  ): Promise<Buffer> {
    const qrBuffer = data.document.arcaAuth?.qrUrl
      ? await this.generateQrPngBuffer(data.document.arcaAuth.qrUrl)
      : null;

    const widthPt = Math.round(widthMm * MM_TO_PT);
    const margin = widthMm === 58 ? 10 : 12;
    const contentWidth = widthPt - margin * 2;
    const estimatedHeight = Math.max(
      340,
      280 + data.document.items.length * 24 + (qrBuffer ? 120 : 20),
    );

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: [widthPt, estimatedHeight],
        margin,
      });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const { title, codeLabel } = this.describeDocumentType(data.document.type);
      const formattedNumber = this.formatDocNumber(
        data.document.pointOfSale,
        data.document.number,
      );

      doc
        .font('Helvetica-Bold')
        .fontSize(widthMm === 58 ? 9 : 11)
        .text(data.emitter.tradeName || data.emitter.businessName, {
          width: contentWidth,
          align: 'center',
        });
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .text(data.emitter.businessName, { width: contentWidth, align: 'center' })
        .text(`CUIT: ${this.formatCuit(data.emitter.cuit)}`, {
          width: contentWidth,
          align: 'center',
        })
        .text(data.emitter.ivaCondition.replace(/_/g, ' '), {
          width: contentWidth,
          align: 'center',
        })
        .text(data.emitter.fiscalAddress || '', {
          width: contentWidth,
          align: 'center',
        });

      doc.moveDown(0.5);
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text(`${title} (${codeLabel})`, { width: contentWidth, align: 'center' })
        .text(`N° ${formattedNumber}`, { width: contentWidth, align: 'center' });
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .text(`Fecha: ${this.formatDateTime(data.document.issueDate)}`, {
          width: contentWidth,
          align: 'center',
        });

      doc.moveDown(0.4);
      doc.text(`Cliente: ${data.document.customerName}`, { width: contentWidth });
      doc.text(
        `IVA: ${data.document.customerIvaCond.replace(/_/g, ' ')}`,
        { width: contentWidth },
      );

      doc.moveDown(0.4);
      doc.text('-'.repeat(widthMm === 58 ? 32 : 44));

      for (const item of data.document.items) {
        doc
          .font('Helvetica-Bold')
          .fontSize(7.5)
          .text(item.nameSnapshot, { width: contentWidth });
        doc
          .font('Helvetica')
          .fontSize(7.5)
          .text(
            `${item.quantity} x ${this.formatARS(item.unitPrice)}   =   ${this.formatARS(item.lineTotal)}`,
            { width: contentWidth, align: 'right' },
          );
      }

      doc.text('-'.repeat(widthMm === 58 ? 32 : 44));
      doc
        .font('Helvetica-Bold')
        .fontSize(widthMm === 58 ? 10 : 12)
        .text(`TOTAL: ${this.formatARS(data.document.totalAmount)}`, {
          width: contentWidth,
          align: 'right',
        });

      if (data.document.payments.length > 0) {
        doc
          .moveDown(0.3)
          .font('Helvetica')
          .fontSize(7)
          .text(
            `Pago: ${data.document.payments
              .map((p) => `${p.method.replace(/_/g, ' ')} ${this.formatARS(p.amount)}`)
              .join(' + ')}`,
            { width: contentWidth },
          );
      }

      if (data.document.arcaAuth?.cae) {
        doc.moveDown(0.5);
        doc
          .font('Helvetica-Bold')
          .fontSize(7.5)
          .text(`CAE: ${data.document.arcaAuth.cae}`, {
            width: contentWidth,
            align: 'center',
          });
        if (data.document.arcaAuth.caeExpirationDate) {
          doc
            .font('Helvetica')
            .fontSize(7)
            .text(
              `Vto. CAE: ${this.formatDate(data.document.arcaAuth.caeExpirationDate)}`,
              { width: contentWidth, align: 'center' },
            );
        }
        if (qrBuffer) {
          const qrSize = widthMm === 58 ? 78 : 96;
          const qrX = (widthPt - qrSize) / 2;
          doc.moveDown(0.3);
          doc.image(qrBuffer, qrX, doc.y, { width: qrSize, height: qrSize });
        }
      }

      doc.end();
    });
  }

  private describeDocumentType(type: DocumentType) {
    const cbte = DOCUMENT_TYPE_TO_CBTE_TIPO[type];
    const codeLabel = cbte ? `COD. ${String(cbte).padStart(2, '0')}` : 'INTERNO';

    if (type.endsWith('_A')) {
      return { letter: 'A', codeLabel, title: type.replace(/_/g, ' ') };
    }
    if (type.endsWith('_B')) {
      return { letter: 'B', codeLabel, title: type.replace(/_/g, ' ') };
    }
    if (type.endsWith('_C')) {
      return { letter: 'C', codeLabel, title: type.replace(/_/g, ' ') };
    }
    if (type === DocumentType.REMITO) {
      return { letter: 'R', codeLabel, title: 'REMITO' };
    }
    if (type === DocumentType.PRESUPUESTO) {
      return { letter: 'P', codeLabel, title: 'PRESUPUESTO' };
    }
    return { letter: 'X', codeLabel, title: type.replace(/_/g, ' ') };
  }

  private formatDocNumber(pv: number, num: number | null) {
    if (num === null) return `${String(pv).padStart(4, '0')}-PENDIENTE`;
    return `${String(pv).padStart(4, '0')}-${String(num).padStart(8, '0')}`;
  }

  private formatARS(value: unknown): string {
    const num = Number(value ?? 0);
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: 'ARS',
    }).format(Number.isFinite(num) ? num : 0);
  }

  private formatDate(value: Date | string): string {
    return new Intl.DateTimeFormat('es-AR', { dateStyle: 'short' }).format(
      new Date(value),
    );
  }

  private formatDateTime(value: Date | string): string {
    return new Intl.DateTimeFormat('es-AR', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(value));
  }

  private formatCuit(raw: string | null | undefined): string {
    if (!raw) return '—';
    const d = raw.replace(/\D/g, '');
    if (d.length !== 11) return raw;
    return `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`;
  }
}

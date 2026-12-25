import { Injectable } from '@nestjs/common';
import { DocumentType, IvaCondition } from '@prisma/client';
import { Jimp } from 'jimp';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { DOCUMENT_TYPE_TO_CBTE_TIPO } from '../../arca/mappers/arca-fiscal.mapper.js';

export interface PrintableDocumentTemplate {
  customTitle?: string | null;
  headerSubtitle?: string | null;
  logoDataUrl?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  primaryColor?: string | null;
  accentColor?: string | null;
  showLogo?: boolean;
  showTradeName?: boolean;
  showSku?: boolean;
  showUnitPrice?: boolean;
  showIvaBreakdown?: boolean;
  showPaymentMethods?: boolean;
  showNotes?: boolean;
  showCustomerAddress?: boolean;
  showSignatureLine?: boolean;
  validityDays?: number | null;
  termsText?: string | null;
  footerText?: string | null;
  defaultFormat?: string | null;
}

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
  template?: PrintableDocumentTemplate | null;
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

  private decodeLogoBuffer(logoDataUrl?: string | null): Buffer | null {
    if (!logoDataUrl) return null;
    const match = logoDataUrl.match(
      /^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/i,
    );
    if (!match) return null;
    try {
      return Buffer.from(match[2], 'base64');
    } catch {
      return null;
    }
  }

  /**
   * Convierte el logo a blanco y negro de alto contraste (sobre fondo blanco)
   * optimizado para impresoras térmicas de 58/80 mm.
   */
  private async prepareThermalLogo(
    rawBuffer: Buffer | null,
  ): Promise<{ buffer: Buffer; aspectRatio: number } | null> {
    if (!rawBuffer) return null;
    try {
      const img = await Jimp.fromBuffer(rawBuffer);
      const { width, height } = img.bitmap;
      const data = img.bitmap.data;

      // Compone transparencia sobre blanco + luminancia B&N con contraste reforzado
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3] / 255;
        const r = data[i] * a + 255 * (1 - a);
        const g = data[i + 1] * a + 255 * (1 - a);
        const b = data[i + 2] * a + 255 * (1 - a);
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        // Contraste térmico alto: oscurece trazos y limpia fondo gris claro a blanco puro
        const boosted =
          lum > 215 ? 255 : Math.max(0, Math.min(255, (lum - 128) * 1.55 + 128));
        data[i] = boosted;
        data[i + 1] = boosted;
        data[i + 2] = boosted;
        data[i + 3] = 255;
      }

      const bwBuffer = await img.getBuffer('image/png');
      return {
        buffer: bwBuffer,
        aspectRatio: height > 0 ? width / height : 1,
      };
    } catch {
      return { buffer: rawBuffer, aspectRatio: 1 };
    }
  }

  async renderA4Pdf(data: PrintableDocumentPayload): Promise<Buffer> {
    const qrBuffer = data.document.arcaAuth?.qrUrl
      ? await this.generateQrPngBuffer(data.document.arcaAuth.qrUrl)
      : null;

    const tpl = data.template ?? {};
    const primaryColor = tpl.primaryColor || '#18181b';
    const accentColor = tpl.accentColor || '#f59e0b';
    const showLogo = tpl.showLogo !== false;
    const showTradeName = tpl.showTradeName !== false;
    const showSku = tpl.showSku !== false;
    const showUnitPrice = tpl.showUnitPrice !== false;
    const showIvaBreakdown = tpl.showIvaBreakdown !== false;
    const showPaymentMethods = tpl.showPaymentMethods !== false;
    const showNotes = tpl.showNotes !== false;
    const showCustomerAddress = tpl.showCustomerAddress !== false;
    const showSignatureLine = Boolean(tpl.showSignatureLine);
    const logoBuffer = showLogo ? this.decodeLogoBuffer(tpl.logoDataUrl) : null;

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 36 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageWidth = doc.page.width - 72;
      const startX = 36;
      const headerTop = 36;
      const headerHeight = 122;

      // Franja superior de acento
      doc.rect(startX, headerTop, pageWidth, 4).fill(accentColor);

      // Marco encabezado fiscal
      doc
        .lineWidth(1.2)
        .rect(startX, headerTop, pageWidth, headerHeight)
        .stroke(primaryColor);
      doc
        .moveTo(startX + pageWidth / 2, headerTop + 48)
        .lineTo(startX + pageWidth / 2, headerTop + headerHeight)
        .stroke(primaryColor);

      // Recuadro central Letra + Código ARCA
      const letterBoxW = 48;
      const letterBoxX = startX + (pageWidth - letterBoxW) / 2;
      doc
        .rect(letterBoxX, headerTop + 4, letterBoxW, 44)
        .fillAndStroke(primaryColor, primaryColor);

      const { letter, codeLabel, title: defaultTitle } =
        this.describeDocumentType(data.document.type);
      const displayTitle = tpl.customTitle?.trim() || defaultTitle;

      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(22)
        .text(letter, letterBoxX, headerTop + 10, {
          width: letterBoxW,
          align: 'center',
        });
      doc
        .fontSize(7)
        .font('Helvetica')
        .text(codeLabel, letterBoxX, headerTop + 34, {
          width: letterBoxW,
          align: 'center',
        });

      // Columna izquierda: Logo + Emisor
      doc.fillColor('#09090b');
      let leftTextX = startX + 10;
      let leftWidth = pageWidth / 2 - 36;
      if (logoBuffer) {
        try {
          doc.image(logoBuffer, startX + 10, headerTop + 12, {
            fit: [44, 44],
          });
          leftTextX = startX + 60;
          leftWidth = pageWidth / 2 - 86;
        } catch {
          // Si el logo falla al decodificar en pdfkit, continuar sin imagen
        }
      }

      const emitterDisplayName = showTradeName
        ? data.emitter.tradeName || data.emitter.businessName
        : data.emitter.businessName;

      doc
        .font('Helvetica-Bold')
        .fontSize(12.5)
        .fillColor(primaryColor)
        .text(emitterDisplayName, leftTextX, headerTop + 12, {
          width: leftWidth,
        });

      let leftY = doc.y + 2;
      if (tpl.headerSubtitle) {
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor('#52525b')
          .text(tpl.headerSubtitle, leftTextX, leftY, { width: leftWidth });
        leftY = doc.y + 2;
      }

      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#09090b')
        .text(`Razón Social: ${data.emitter.businessName}`, startX + 10, Math.max(leftY, headerTop + 60), {
          width: pageWidth / 2 - 36,
        })
        .text(`Domicilio: ${data.emitter.fiscalAddress || '—'}`, {
          width: pageWidth / 2 - 36,
        })
        .text(`Cond. IVA: ${data.emitter.ivaCondition.replace(/_/g, ' ')}`, {
          width: pageWidth / 2 - 36,
        });

      const contactParts = [tpl.phone, tpl.email, tpl.website].filter(Boolean);
      if (contactParts.length > 0) {
        doc
          .fontSize(7.5)
          .fillColor('#52525b')
          .text(contactParts.join(' · '), { width: pageWidth / 2 - 36 });
      }

      // Columna derecha: Comprobante + Datos Fiscales
      const rightX = startX + pageWidth / 2 + 30;
      const rightWidth = pageWidth / 2 - 40;
      const formattedNumber = this.formatDocNumber(
        data.document.pointOfSale,
        data.document.number,
      );
      doc
        .fillColor(primaryColor)
        .font('Helvetica-Bold')
        .fontSize(11.5)
        .text(displayTitle, rightX, headerTop + 12, { width: rightWidth });
      doc
        .fillColor('#09090b')
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(`N° ${formattedNumber}`, rightX, doc.y + 2, {
          width: rightWidth,
        });
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .text(
          `Fecha emisión: ${this.formatDate(data.document.issueDate)}`,
          rightX,
          doc.y + 4,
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

      if (tpl.validityDays && tpl.validityDays > 0) {
        doc
          .font('Helvetica-Bold')
          .fontSize(8)
          .fillColor(primaryColor)
          .text(`Validez del comprobante: ${tpl.validityDays} días`, {
            width: rightWidth,
          });
      }

      // Recuadro Cliente
      const customerTop = headerTop + headerHeight + 10;
      const customerHeight = showCustomerAddress ? 52 : 38;
      doc
        .lineWidth(0.8)
        .rect(startX, customerTop, pageWidth, customerHeight)
        .stroke('#a1a1aa');
      doc
        .fillColor('#09090b')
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
          customerTop + 22,
        );
      if (showCustomerAddress) {
        doc.text(
          `Domicilio: ${data.document.customerAddress || '—'}`,
          startX + 10,
          customerTop + 36,
        );
      }

      // Tabla de ítems
      let y = customerTop + customerHeight + 12;
      doc.rect(startX, y, pageWidth, 20).fill(primaryColor);
      doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8.5);
      if (showSku) {
        doc.text('SKU', startX + 6, y + 6, { width: 65 });
      }
      const descX = showSku ? startX + 74 : startX + 8;
      const descW =
        (showSku ? 225 : 291) + (showUnitPrice ? 0 : 80);
      doc.text('Descripción', descX, y + 6, { width: descW });
      const qtyX = descX + descW + 4;
      doc.text('Cant.', qtyX, y + 6, { width: 40, align: 'right' });
      if (showUnitPrice) {
        doc.text('P. Unit.', qtyX + 44, y + 6, { width: 80, align: 'right' });
      }
      doc.text('Subtotal', startX + pageWidth - 94, y + 6, {
        width: 88,
        align: 'right',
      });

      y += 24;
      doc.font('Helvetica').fontSize(8.5).fillColor('#09090b');

      for (const item of data.document.items) {
        if (y > 650) {
          doc.addPage();
          y = 40;
        }
        if (showSku) {
          doc.text(item.skuSnapshot, startX + 6, y, { width: 65 });
        }
        doc.text(item.nameSnapshot, descX, y, { width: descW });
        doc.text(String(item.quantity), qtyX, y, {
          width: 40,
          align: 'right',
        });
        if (showUnitPrice) {
          doc.text(this.formatARS(item.unitPrice), qtyX + 44, y, {
            width: 80,
            align: 'right',
          });
        }
        doc.text(this.formatARS(item.lineTotal), startX + pageWidth - 94, y, {
          width: 88,
          align: 'right',
        });
        y += 18;
        doc
          .moveTo(startX, y - 3)
          .lineTo(startX + pageWidth, y - 3)
          .stroke('#e4e4e7');
      }

      // Totales compactos inmediatamente debajo de los ítems (sin gran hueco blanco)
      let totalsTop = y + 14;
      const estimatedFooterBlock = (showSignatureLine ? 46 : 0) + 195;
      if (totalsTop + estimatedFooterBlock > doc.page.height - 36) {
        doc.addPage();
        totalsTop = 40;
      }
      doc
        .lineWidth(1)
        .rect(startX + 300, totalsTop, pageWidth - 300, 72)
        .stroke(primaryColor);
      doc.font('Helvetica').fontSize(9).fillColor('#09090b');

      if (showIvaBreakdown && Number(data.document.ivaTotal) > 0) {
        doc.text('Subtotal Neto:', startX + 310, totalsTop + 10);
        doc.text(
          this.formatARS(data.document.subtotalNet),
          startX + 410,
          totalsTop + 10,
          { width: 102, align: 'right' },
        );
        doc.text('IVA:', startX + 310, totalsTop + 26);
        doc.text(
          this.formatARS(data.document.ivaTotal),
          startX + 410,
          totalsTop + 26,
          { width: 102, align: 'right' },
        );
      }

      doc.font('Helvetica-Bold').fontSize(12).fillColor(primaryColor);
      doc.text('TOTAL:', startX + 310, totalsTop + 46);
      doc.text(
        this.formatARS(data.document.totalAmount),
        startX + 400,
        totalsTop + 46,
        { width: 112, align: 'right' },
      );

      // Bloque izquierdo junto a totales: Medios de pago, Notas, Condiciones
      let leftMetaY = totalsTop + 6;
      doc.font('Helvetica').fontSize(8).fillColor('#3f3f46');

      if (showPaymentMethods && data.document.payments.length > 0) {
        doc.text(
          `Medios de pago: ${data.document.payments
            .map(
              (p) =>
                `${p.method.replace(/_/g, ' ')} (${this.formatARS(p.amount)})`,
            )
            .join(' + ')}`,
          startX,
          leftMetaY,
          { width: 285 },
        );
        leftMetaY = doc.y + 4;
      }

      if (showNotes && data.document.notes) {
        doc.text(`Observaciones: ${data.document.notes}`, startX, leftMetaY, {
          width: 285,
        });
        leftMetaY = doc.y + 4;
      }

      if (tpl.termsText) {
        doc.fontSize(7.5).text(tpl.termsText, startX, leftMetaY, {
          width: 285,
        });
        leftMetaY = doc.y + 4;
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
            leftMetaY,
            { width: 285 },
          );
      }

      const afterTotalsY = Math.max(totalsTop + 82, leftMetaY + 6);

      // Línea de firma opcional (ideal Remitos)
      let footerTop = afterTotalsY + 12;
      if (showSignatureLine) {
        const sigY = afterTotalsY + 26;
        doc
          .moveTo(startX, sigY)
          .lineTo(startX + 165, sigY)
          .stroke('#71717a');
        doc
          .moveTo(startX + 185, sigY)
          .lineTo(startX + 350, sigY)
          .stroke('#71717a');
        doc
          .moveTo(startX + 370, sigY)
          .lineTo(startX + pageWidth, sigY)
          .stroke('#71717a');
        doc
          .font('Helvetica')
          .fontSize(7.5)
          .fillColor('#52525b')
          .text('Firma conforme', startX, sigY + 4, { width: 165, align: 'center' })
          .text('Aclaración', startX + 185, sigY + 4, { width: 165, align: 'center' })
          .text('DNI / Fecha', startX + 370, sigY + 4, {
            width: pageWidth - 370,
            align: 'center',
          });
        footerTop = sigY + 26;
      }

      // Pie fiscal ARCA con QR oficial embebido + pie personalizado
      doc
        .lineWidth(1.2)
        .moveTo(startX, footerTop)
        .lineTo(startX + pageWidth, footerTop)
        .stroke(primaryColor);

      if (qrBuffer) {
        doc.image(qrBuffer, startX, footerTop + 8, { width: 88, height: 88 });
      }

      const caeX = qrBuffer ? startX + 102 : startX;
      doc.fillColor('#09090b');
      if (data.document.arcaAuth?.cae) {
        doc
          .font('Helvetica-Bold')
          .fontSize(10)
          .text('Comprobante Autorizado por ARCA', caeX, footerTop + 12);
        doc
          .font('Helvetica')
          .fontSize(9)
          .text(`CAE N°: ${data.document.arcaAuth.cae}`, caeX, footerTop + 28)
          .text(
            `Fecha Vto. CAE: ${
              data.document.arcaAuth.caeExpirationDate
                ? this.formatDate(data.document.arcaAuth.caeExpirationDate)
                : '—'
            }`,
            caeX,
            footerTop + 43,
          )
          .fontSize(7.5)
          .fillColor('#52525b')
          .text(
            `Ambiente: ${data.document.arcaAuth.environment} · Verificá este comprobante escaneando el código QR.`,
            caeX,
            footerTop + 60,
          );
      } else {
        doc
          .font('Helvetica')
          .fontSize(8.5)
          .fillColor('#52525b')
          .text(
            'Documento no válido como factura fiscal ARCA.',
            caeX,
            footerTop + 14,
          );
      }

      if (tpl.footerText) {
        doc
          .font('Helvetica-Bold')
          .fontSize(8)
          .fillColor(primaryColor)
          .text(tpl.footerText, caeX, footerTop + 76, {
            width: pageWidth - (caeX - startX),
          });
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

    const tpl = data.template ?? {};
    const showLogo = tpl.showLogo !== false;
    const rawLogoBuffer = showLogo ? this.decodeLogoBuffer(tpl.logoDataUrl) : null;
    const thermalLogo = await this.prepareThermalLogo(rawLogoBuffer);

    const widthPt = Math.round(widthMm * MM_TO_PT);
    const margin = widthMm === 58 ? 8 : 10;

    // Pase 1: medir altura exacta del contenido para evitar papel en blanco o páginas extra
    const measuredHeight = await this.drawThermalTicket(
      data,
      widthMm,
      widthPt,
      margin,
      thermalLogo,
      qrBuffer,
      4000,
    ).then((r) => r.finalY);

    const exactHeight = Math.max(180, Math.ceil(measuredHeight + margin + 8));

    // Pase 2: generar el PDF con altura exacta al contenido
    const finalResult = await this.drawThermalTicket(
      data,
      widthMm,
      widthPt,
      margin,
      thermalLogo,
      qrBuffer,
      exactHeight,
    );
    return finalResult.buffer;
  }

  private drawThermalTicket(
    data: PrintableDocumentPayload,
    widthMm: 58 | 80,
    widthPt: number,
    margin: number,
    thermalLogo: { buffer: Buffer; aspectRatio: number } | null,
    qrBuffer: Buffer | null,
    pageHeight: number,
  ): Promise<{ buffer: Buffer; finalY: number }> {
    const tpl = data.template ?? {};
    const showTradeName = tpl.showTradeName !== false;
    const showSku = tpl.showSku !== false;
    const showPaymentMethods = tpl.showPaymentMethods !== false;
    const showNotes = tpl.showNotes !== false;
    const showSignatureLine = Boolean(tpl.showSignatureLine);
    const contentWidth = widthPt - margin * 2;

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: [widthPt, pageHeight],
        margin,
      });
      const chunks: Buffer[] = [];
      let finalY = margin;
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve({ buffer: Buffer.concat(chunks), finalY }));
      doc.on('error', reject);

      const { title: defaultTitle, codeLabel } = this.describeDocumentType(
        data.document.type,
      );
      const displayTitle = tpl.customTitle?.trim() || defaultTitle;
      const formattedNumber = this.formatDocNumber(
        data.document.pointOfSale,
        data.document.number,
      );

      if (thermalLogo) {
        try {
          const maxW = Math.round(contentWidth * 0.78);
          const maxH = widthMm === 58 ? 58 : 78;
          const drawW = Math.min(maxW, Math.round(maxH * thermalLogo.aspectRatio));
          const drawH = Math.min(
            maxH,
            Math.round(drawW / Math.max(thermalLogo.aspectRatio, 0.1)),
          );
          const logoX = (widthPt - drawW) / 2;
          doc.image(thermalLogo.buffer, logoX, doc.y, {
            fit: [drawW, drawH],
            align: 'center',
            valign: 'center',
          });
          doc.y += drawH + 6;
        } catch {
          // continuar sin logo
        }
      }

      const emitterName = showTradeName
        ? data.emitter.tradeName || data.emitter.businessName
        : data.emitter.businessName;

      doc
        .font('Helvetica-Bold')
        .fontSize(widthMm === 58 ? 9 : 11)
        .text(emitterName, {
          width: contentWidth,
          align: 'center',
        });

      if (tpl.headerSubtitle) {
        doc
          .font('Helvetica')
          .fontSize(7)
          .text(tpl.headerSubtitle, { width: contentWidth, align: 'center' });
      }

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
        });
      if (data.emitter.fiscalAddress) {
        doc.text(data.emitter.fiscalAddress, {
          width: contentWidth,
          align: 'center',
        });
      }

      const contactParts = [tpl.phone, tpl.email, tpl.website].filter(Boolean);
      if (contactParts.length > 0) {
        doc.fontSize(7).text(contactParts.join(' · '), {
          width: contentWidth,
          align: 'center',
        });
      }

      doc.moveDown(0.35);
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text(`${displayTitle} (${codeLabel})`, {
          width: contentWidth,
          align: 'center',
        })
        .text(`N° ${formattedNumber}`, { width: contentWidth, align: 'center' });
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .text(`Fecha: ${this.formatDateTime(data.document.issueDate)}`, {
          width: contentWidth,
          align: 'center',
        });

      if (tpl.validityDays && tpl.validityDays > 0) {
        doc.text(`Validez: ${tpl.validityDays} días`, {
          width: contentWidth,
          align: 'center',
        });
      }

      doc.moveDown(0.3);
      doc.text(`Cliente: ${data.document.customerName}`, { width: contentWidth });
      doc.text(
        `IVA: ${data.document.customerIvaCond.replace(/_/g, ' ')}`,
        { width: contentWidth },
      );

      doc.moveDown(0.3);
      doc.text('-'.repeat(widthMm === 58 ? 32 : 44));

      for (const item of data.document.items) {
        doc
          .font('Helvetica-Bold')
          .fontSize(7.5)
          .text(
            showSku ? `[${item.skuSnapshot}] ${item.nameSnapshot}` : item.nameSnapshot,
            { width: contentWidth },
          );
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

      if (showPaymentMethods && data.document.payments.length > 0) {
        doc
          .moveDown(0.25)
          .font('Helvetica')
          .fontSize(7)
          .text(
            `Pago: ${data.document.payments
              .map((p) => `${p.method.replace(/_/g, ' ')} ${this.formatARS(p.amount)}`)
              .join(' + ')}`,
            { width: contentWidth },
          );
      }

      if (showNotes && data.document.notes) {
        doc
          .moveDown(0.25)
          .font('Helvetica')
          .fontSize(7)
          .text(`Obs: ${data.document.notes}`, { width: contentWidth });
      }

      if (data.document.arcaAuth?.cae) {
        doc.moveDown(0.35);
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
          const qrSize = widthMm === 58 ? 72 : 88;
          const qrX = (widthPt - qrSize) / 2;
          doc.moveDown(0.25);
          doc.image(qrBuffer, qrX, doc.y, { width: qrSize, height: qrSize });
          doc.y += qrSize + 4;
        }
      }

      if (showSignatureLine) {
        doc.moveDown(1);
        doc
          .font('Helvetica')
          .fontSize(7)
          .text('___________________________', {
            width: contentWidth,
            align: 'center',
          })
          .text('Firma / Aclaración / DNI', {
            width: contentWidth,
            align: 'center',
          });
      }

      if (tpl.termsText) {
        doc
          .moveDown(0.3)
          .font('Helvetica')
          .fontSize(6.8)
          .text(tpl.termsText, { width: contentWidth, align: 'center' });
      }

      if (tpl.footerText) {
        doc
          .moveDown(0.3)
          .font('Helvetica-Bold')
          .fontSize(7.5)
          .text(tpl.footerText, { width: contentWidth, align: 'center' });
      }

      finalY = doc.y;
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

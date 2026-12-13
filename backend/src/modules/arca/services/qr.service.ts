import { Injectable } from '@nestjs/common';

export interface ArcaQrInput {
  issueDate: Date;
  emitterCuit: string;
  pointOfSale: number;
  cbteTipo: number;
  cbteNro: number;
  totalAmount: number;
  customerDocType: number;
  customerDocNumber: number;
  cae: string;
}

@Injectable()
export class ArcaQrService {
  /**
   * Genera el payload oficial de 13 campos exigido por ARCA y la URL codificada en Base64.
   */
  buildQrData(input: ArcaQrInput) {
    const fecha = input.issueDate.toISOString().slice(0, 10);
    const payload = {
      ver: 1,
      fecha,
      cuit: Number(input.emitterCuit.replace(/\D/g, '')),
      ptoVta: input.pointOfSale,
      tipoCmp: input.cbteTipo,
      nroCmp: input.cbteNro,
      importe: Number(input.totalAmount.toFixed(2)),
      moneda: 'PES',
      ctz: 1,
      tipoDocRec: input.customerDocType,
      nroDocRec: input.customerDocNumber,
      tipoCodAut: 'E',
      codAut: Number(input.cae),
    };

    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
      'base64',
    );
    const url = `https://www.arca.gob.ar/fe/qr/?p=${encoded}`;

    return { payload, url };
  }
}

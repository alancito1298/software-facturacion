import {
  DocIdentityType,
  DocumentType,
  EmitterIvaCondition,
  IvaCondition,
} from '@prisma/client';

export const DOCUMENT_TYPE_TO_CBTE_TIPO: Partial<Record<DocumentType, number>> = {
  [DocumentType.FACTURA_A]: 1,
  [DocumentType.NOTA_DEBITO_A]: 2,
  [DocumentType.NOTA_CREDITO_A]: 3,
  [DocumentType.FACTURA_B]: 6,
  [DocumentType.NOTA_DEBITO_B]: 7,
  [DocumentType.NOTA_CREDITO_B]: 8,
  [DocumentType.FACTURA_C]: 11,
  [DocumentType.NOTA_DEBITO_C]: 12,
  [DocumentType.NOTA_CREDITO_C]: 13,
};

export const DOC_IDENTITY_TO_ARCA_TIPO: Record<DocIdentityType, number> = {
  [DocIdentityType.CUIT]: 80,
  [DocIdentityType.CUIL]: 86,
  [DocIdentityType.DNI]: 96,
  [DocIdentityType.SIN_IDENTIFICAR]: 99,
};

/**
 * Tabla oficial CondicionIVAReceptorId (RG 5616 ARCA).
 */
export const IVA_CONDITION_TO_RECEPTOR_ID: Record<IvaCondition, number> = {
  [IvaCondition.RESPONSABLE_INSCRIPTO]: 1,
  [IvaCondition.EXENTO]: 4,
  [IvaCondition.CONSUMIDOR_FINAL]: 5,
  [IvaCondition.MONOTRIBUTISTA]: 6,
};

export function mapIvaRateToArcaId(ivaRate: number): number {
  if (Math.abs(ivaRate - 21) < 0.01) return 5;
  if (Math.abs(ivaRate - 10.5) < 0.01) return 4;
  if (Math.abs(ivaRate - 27) < 0.01) return 6;
  return 3; // 0%
}

export function isFiscalDocumentType(type: DocumentType): boolean {
  return DOCUMENT_TYPE_TO_CBTE_TIPO[type] !== undefined;
}

/**
 * Resuelve automáticamente Factura A, B o C según condición IVA del comercio y cliente.
 * - Monotributista -> siempre Factura C
 * - Responsable Inscripto -> A para RI o Monotributista (Ley 27.618 / RG 5003), B para CF o Exento
 */
export function resolveInvoiceDocumentType(
  emitterCondition: EmitterIvaCondition,
  customerCondition: IvaCondition,
): DocumentType {
  if (emitterCondition === EmitterIvaCondition.MONOTRIBUTISTA) {
    return DocumentType.FACTURA_C;
  }

  if (
    customerCondition === IvaCondition.RESPONSABLE_INSCRIPTO ||
    customerCondition === IvaCondition.MONOTRIBUTISTA
  ) {
    return DocumentType.FACTURA_A;
  }

  return DocumentType.FACTURA_B;
}

export function resolveCreditNoteType(originalType: DocumentType): DocumentType {
  switch (originalType) {
    case DocumentType.FACTURA_A:
    case DocumentType.NOTA_DEBITO_A:
      return DocumentType.NOTA_CREDITO_A;
    case DocumentType.FACTURA_B:
    case DocumentType.NOTA_DEBITO_B:
      return DocumentType.NOTA_CREDITO_B;
    case DocumentType.FACTURA_C:
    case DocumentType.NOTA_DEBITO_C:
      return DocumentType.NOTA_CREDITO_C;
    default:
      return DocumentType.NOTA_CREDITO_INTERNA;
  }
}

export function resolveDebitNoteType(originalType: DocumentType): DocumentType {
  switch (originalType) {
    case DocumentType.FACTURA_A:
    case DocumentType.NOTA_CREDITO_A:
      return DocumentType.NOTA_DEBITO_A;
    case DocumentType.FACTURA_B:
    case DocumentType.NOTA_CREDITO_B:
      return DocumentType.NOTA_DEBITO_B;
    case DocumentType.FACTURA_C:
    case DocumentType.NOTA_CREDITO_C:
      return DocumentType.NOTA_DEBITO_C;
    default:
      return DocumentType.NOTA_DEBITO_INTERNA;
  }
}

/**
 * Valida CUIT/CUIL argentino (11 dígitos + dígito verificador módulo 11).
 */
export function isValidCuit(rawCuit: string): boolean {
  const digits = rawCuit.replace(/\D/g, '');
  if (digits.length !== 11) return false;

  const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * weights[i];
  }
  const mod = 11 - (sum % 11);
  const checkDigit = mod === 11 ? 0 : mod === 10 ? 9 : mod;
  return checkDigit === Number(digits[10]);
}

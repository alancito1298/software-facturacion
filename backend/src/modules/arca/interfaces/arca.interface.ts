import {
  ArcaEnvironment,
  DocIdentityType,
  IvaCondition,
} from '@prisma/client';

export interface ArcaIvaBreakdownItem {
  id: number; // 3=0%, 4=10.5%, 5=21%, 6=27%
  baseImp: number;
  importe: number;
}

export interface ArcaAssociatedVoucher {
  tipo: number;
  ptoVta: number;
  nro: number;
  cuit?: string;
}

export interface ArcaAuthorizeInput {
  environment: ArcaEnvironment;
  emitterCuit: string;
  pointOfSale: number;
  cbteTipo: number;
  cbteNro: number;
  issueDate: Date;
  concept: number; // 1 = Productos
  docTipo: number; // 80=CUIT, 96=DNI, 99=Sin identificar
  docNro: number;
  condicionIvaReceptorId: number; // RG 5616
  impTotal: number;
  impNeto: number;
  impIva: number;
  ivaItems: ArcaIvaBreakdownItem[];
  associatedVouchers?: ArcaAssociatedVoucher[];
}

export interface ArcaAuthorizeResult {
  approved: boolean;
  cbteNro: number;
  cae?: string;
  caeExpirationDate?: Date;
  observations: Array<{ code: number; message: string }>;
  requestPayload: Record<string, unknown>;
  responsePayload: Record<string, unknown>;
}

export interface ArcaVoucherQueryResult {
  found: boolean;
  cae?: string;
  caeExpirationDate?: Date;
  impTotal?: number;
  raw?: Record<string, unknown>;
}

export interface ArcaTaxpayerInfo {
  cuit: string;
  businessName: string;
  docType: DocIdentityType;
  ivaCondition: IvaCondition;
  fiscalAddress: string;
  active: boolean;
  source: 'MOCK' | 'ARCA_PADRON_A5';
}

export interface ArcaHealthStatus {
  environment: ArcaEnvironment;
  connected: boolean;
  message: string;
  checkedAt: string;
}

export interface IArcaProvider {
  getLastAuthorizedNumber(
    environment: ArcaEnvironment,
    pointOfSale: number,
    cbteTipo: number,
  ): Promise<number>;

  authorizeVoucher(input: ArcaAuthorizeInput): Promise<ArcaAuthorizeResult>;

  queryVoucher(
    environment: ArcaEnvironment,
    pointOfSale: number,
    cbteTipo: number,
    cbteNro: number,
  ): Promise<ArcaVoucherQueryResult>;

  getTaxpayerByCuit(
    environment: ArcaEnvironment,
    cuit: string,
  ): Promise<ArcaTaxpayerInfo>;

  checkHealth(environment: ArcaEnvironment): Promise<ArcaHealthStatus>;
}

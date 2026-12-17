export type UserRole = "ADMIN" | "VENDEDOR";

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  fullName: string;
  role: UserRole;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

export interface Category {
  id: string;
  name: string;
}

export interface Supplier {
  id: string;
  name: string;
  cuit: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  isActive: boolean;
  _count?: { products: number };
}

export interface ProductSupplierLink {
  id: string;
  productId: string;
  supplierId: string;
  supplierSku: string | null;
  costPrice: string;
  isPrimary: boolean;
  lastCostUpdatedAt: string;
  supplier: {
    id: string;
    name: string;
  };
}

export interface ProductEquivalentItem {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  brand: string | null;
  salePrice: string;
  currentStock: number;
  notes: string | null;
}

export interface ProductPriceHistoryItem {
  id: string;
  oldCostPrice: string;
  newCostPrice: string;
  oldSalePrice: string;
  newSalePrice: string;
  reason: string | null;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    username: string;
  };
}

export interface Product {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  description: string | null;
  brand: string | null;
  categoryId: string | null;
  category: { id: string; name: string } | null;
  unit: "UNIT";
  costPrice: string;
  marginPercent: string;
  salePrice: string;
  ivaRate: string;
  minStock: number;
  currentStock: number;
  isLowStock: boolean;
  isActive: boolean;
  suppliers?: ProductSupplierLink[];
  equivalents?: ProductEquivalentItem[];
  priceHistory?: ProductPriceHistoryItem[];
  _count?: {
    equivalentsFrom: number;
    equivalentsTo: number;
  };
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
  };
}

export type StockMovementType =
  | "PURCHASE_IN"
  | "SALE_OUT"
  | "REMITO_OUT"
  | "RETURN_IN"
  | "ADJUSTMENT_IN"
  | "ADJUSTMENT_OUT";

export interface StockMovement {
  id: string;
  type: StockMovementType;
  quantityDelta: number;
  balanceAfter: number;
  unitCost: string | null;
  reason: string | null;
  createdAt: string;
  product: { id: string; sku: string; name: string };
  warehouse: { id: string; code: string; name: string };
  user: { id: string; fullName: string; username: string };
}

export interface LowStockAlert {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  brand: string | null;
  category: { id: string; name: string } | null;
  currentStock: number;
  minStock: number;
  deficit: number;
}

export interface DashboardSummary {
  totalActiveProducts: number;
  lowStockCount: number;
  lowStockTopAlerts: LowStockAlert[];
  todaySalesCount: number;
  todaySalesTotal: number;
  pendingArcaCount: number;
  arca: {
    environment: "MOCK" | "HOMOLOGACION" | "PRODUCCION";
    pointOfSale: number;
    ivaCondition: "RESPONSABLE_INSCRIPTO" | "MONOTRIBUTISTA";
    hasCertificate: boolean;
    certExpiresAt: string | null;
    certDaysRemaining?: number | null;
    certAlertLevel?:
      | "NONE"
      | "INFO_30D"
      | "WARNING_15D"
      | "CRITICAL_7D"
      | "EXPIRED";
  };
}

export type IvaCondition =
  | "RESPONSABLE_INSCRIPTO"
  | "MONOTRIBUTISTA"
  | "EXENTO"
  | "CONSUMIDOR_FINAL";

export type DocIdentityType = "CUIT" | "CUIL" | "DNI" | "SIN_IDENTIFICAR";

export type PaymentMethod =
  | "EFECTIVO"
  | "TRANSFERENCIA"
  | "TARJETA_DEBITO"
  | "TARJETA_CREDITO"
  | "CUENTA_CORRIENTE";

export type DocumentType =
  | "FACTURA_A"
  | "FACTURA_B"
  | "FACTURA_C"
  | "NOTA_CREDITO_A"
  | "NOTA_CREDITO_B"
  | "NOTA_CREDITO_C"
  | "NOTA_DEBITO_A"
  | "NOTA_DEBITO_B"
  | "NOTA_DEBITO_C"
  | "REMITO"
  | "PRESUPUESTO"
  | "NOTA_CREDITO_INTERNA"
  | "NOTA_DEBITO_INTERNA";

export type DocumentStatus =
  | "DRAFT"
  | "PENDIENTE_ARCA"
  | "AUTORIZADO"
  | "RECHAZADO_ARCA"
  | "EMITIDO"
  | "CONVERTIDO"
  | "ANULADO";

export interface Customer {
  id: string;
  businessName: string;
  docType: DocIdentityType;
  docNumber: string | null;
  ivaCondition: IvaCondition;
  fiscalAddress: string | null;
  email: string | null;
  phone: string | null;
  creditLimit: string | null;
  currentBalance: string;
  isGenericFinal: boolean;
  isActive: boolean;
}

export interface ArcaTaxpayerInfo {
  cuit: string;
  businessName: string;
  docType: DocIdentityType;
  ivaCondition: IvaCondition;
  fiscalAddress: string;
  active: boolean;
  source: "MOCK" | "ARCA_PADRON_A5";
}

export interface CurrentAccountMovementItem {
  id: string;
  type:
    | "DEBIT_SALE"
    | "CREDIT_PAYMENT"
    | "CREDIT_NOTE"
    | "DEBIT_NOTE"
    | "ADJUSTMENT";
  amountDelta: string;
  balanceAfter: string;
  description: string;
  createdAt: string;
  document?: {
    id: string;
    type: DocumentType;
    pointOfSale: number;
    number: number | null;
    status: DocumentStatus;
  } | null;
  payment?: {
    id: string;
    receiptNumber: number;
    method: PaymentMethod;
    reference: string | null;
  } | null;
  user: { id: string; fullName: string; username: string };
}

export interface CurrentAccountStatement {
  customer: {
    id: string;
    businessName: string;
    docType: DocIdentityType;
    docNumber: string | null;
    ivaCondition: IvaCondition;
    creditLimit: string | null;
    currentBalance: string;
  };
  movements: CurrentAccountMovementItem[];
}

export interface DocumentItemRecord {
  id: string;
  productId: string | null;
  skuSnapshot: string;
  nameSnapshot: string;
  quantity: number;
  unitPrice: string;
  netUnitPrice: string;
  ivaRate: string;
  ivaAmount: string;
  lineNetTotal: string;
  lineTotal: string;
}

export interface DocumentPaymentRecord {
  id: string;
  method: PaymentMethod;
  amount: string;
  reference: string | null;
}

export interface ArcaAuthRecord {
  environment: "MOCK" | "HOMOLOGACION" | "PRODUCCION";
  cbteTipo: number;
  pointOfSale: number;
  cbteNro: number | null;
  cae: string | null;
  caeExpirationDate: string | null;
  qrUrl: string | null;
  lastError: string | null;
}

export interface DocumentRecord {
  id: string;
  type: DocumentType;
  status: DocumentStatus;
  pointOfSale: number;
  number: number | null;
  issueDate: string;
  customerId: string;
  customerName: string;
  customerDocType: DocIdentityType;
  customerDocNum: string | null;
  customerIvaCond: IvaCondition;
  customerAddress: string | null;
  subtotalNet: string;
  ivaTotal: string;
  totalAmount: string;
  notes: string | null;
  arcaAuth: ArcaAuthRecord | null;
  payments: DocumentPaymentRecord[];
  items?: DocumentItemRecord[];
  user?: { id: string; fullName: string; username: string };
  _count?: { items: number; adjustingDocs: number };
}

export type CertStorageType = "DATABASE" | "DISK" | "NONE";

export interface FiscalConfig {
  id: string;
  name: string;
  isActive: boolean;
  cuit: string;
  businessName: string;
  tradeName: string | null;
  ivaCondition: "RESPONSABLE_INSCRIPTO" | "MONOTRIBUTISTA";
  grossIncomeNumber: string | null;
  activityStartDate: string | null;
  fiscalAddress: string;
  pointOfSale: number;
  arcaEnvironment: "MOCK" | "HOMOLOGACION" | "PRODUCCION";
  allowNegativeStock: boolean;
  certSubject: string | null;
  certExpiresAt: string | null;
  hasCertificate: boolean;
  hasPendingKey: boolean;
  certStorage: CertStorageType;
  createdAt?: string;
  updatedAt?: string;
}

export interface ArcaConnectionTestResult {
  profileId: string;
  profileName: string;
  cuit: string;
  pointOfSale: number;
  environment: "MOCK" | "HOMOLOGACION" | "PRODUCCION";
  hasCertificate: boolean;
  certExpiresAt: string | null;
  wsfeOk: boolean;
  wsaaOk: boolean;
  wsaaExpiresAt: string | null;
  wsaaMessage: string;
  connected: boolean;
  message: string;
  checkedAt: string;
}

export interface GeneratedCsrResult {
  csrPem: string;
  privateKeyPem: string;
  subject: string;
  filename: string;
  profile: FiscalConfig;
}

export interface ManagedUser {
  id: string;
  email: string;
  username: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

import {
  ArcaEnvironment,
  DailyReportStatus,
  DocIdentityType,
  DocumentStatus,
  DocumentTemplateKind,
  DocumentType,
  EmitterIvaCondition,
  IvaCondition,
  PaymentMethod,
  PrismaClient,
  StockMovementType,
  UserRole,
} from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

function getTodayArgentinaDate(): string {
  const now = new Date();
  const ar = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  return ar.toISOString().slice(0, 10);
}

async function main() {
  const todayStr = getTodayArgentinaDate();

  const admin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
  if (!admin) {
    throw new Error('No se encontró usuario ADMIN.');
  }

  // 1. Crear o recuperar el comercio Librería
  const business = await prisma.business.upsert({
    where: { code: 'LIBRERIA' },
    update: {},
    create: {
      code: 'LIBRERIA',
      name: 'Librería Papelera del Centro',
      cuit: '27312456789',
      address: 'Av. Santa Fe 2450, CABA',
      phone: '11-4822-3344',
      isActive: true,
    },
  });

  const businessId = business.id;

  // 2. Depósito principal aislado
  let warehouse = await prisma.warehouse.findFirst({
    where: { businessId, code: 'MAIN' },
  });
  if (!warehouse) {
    warehouse = await prisma.warehouse.create({
      data: {
        businessId,
        code: 'MAIN',
        name: 'Depósito Librería',
        isDefault: true,
        isActive: true,
      },
    });
  }

  // 3. Perfil Fiscal (AFIP/ARCA)
  const existingFiscal = await prisma.fiscalConfig.findFirst({
    where: { businessId },
  });
  if (!existingFiscal) {
    await prisma.fiscalConfig.create({
      data: {
        businessId,
        name: 'Perfil Principal - Librería',
        isActive: true,
        cuit: '27312456789',
        businessName: 'Librería Papelera del Centro',
        tradeName: 'Librería del Centro',
        ivaCondition: EmitterIvaCondition.MONOTRIBUTISTA,
        fiscalAddress: 'Av. Santa Fe 2450, CABA',
        pointOfSale: 1,
        arcaEnvironment: ArcaEnvironment.MOCK,
        allowNegativeStock: false,
      },
    });
  }

  // 4. Secuencias de comprobantes
  for (const type of [
    DocumentType.REMITO,
    DocumentType.PRESUPUESTO,
    DocumentType.NOTA_CREDITO_INTERNA,
    DocumentType.NOTA_DEBITO_INTERNA,
  ]) {
    const seq = await prisma.documentSequence.findFirst({
      where: { businessId, pointOfSale: 1, type },
    });
    if (!seq) {
      await prisma.documentSequence.create({
        data: { businessId, pointOfSale: 1, type, lastNumber: 0 },
      });
    }
  }

  // 5. Plantillas personalizadas de Librería (paleta azul)
  const templates = [
    {
      kind: DocumentTemplateKind.FACTURA,
      customTitle: 'FACTURA C',
      headerSubtitle: 'Librería Escolar, Comercial y Artística',
      phone: '11-4822-3344',
      primaryColor: '#1e3a8a',
      accentColor: '#38bdf8',
      footerText: '¡Gracias por elegir Librería del Centro!',
    },
    {
      kind: DocumentTemplateKind.REMITO,
      customTitle: 'REMITO DE ENTREGA',
      headerSubtitle: 'Documento no válido como factura',
      phone: '11-4822-3344',
      primaryColor: '#1e3a8a',
      accentColor: '#0284c7',
      showIvaBreakdown: false,
      showSignatureLine: true,
      termsText: 'Mercadería entregada en conformidad.',
      footerText: 'Librería Papelera del Centro',
    },
    {
      kind: DocumentTemplateKind.PRESUPUESTO,
      customTitle: 'PRESUPUESTO ESCOLAR / COMERCIAL',
      headerSubtitle: 'Cotización — Documento no fiscal',
      phone: '11-4822-3344',
      primaryColor: '#0f172a',
      accentColor: '#38bdf8',
      showIvaBreakdown: false,
      showPaymentMethods: false,
      validityDays: 10,
      termsText: 'Precios válidos por 10 días.',
      footerText: 'Consultanos por listas escolares con descuento.',
    },
  ];
  for (const t of templates) {
    const exists = await prisma.documentTemplate.findFirst({
      where: { businessId, kind: t.kind },
    });
    if (!exists) {
      await prisma.documentTemplate.create({
        data: { businessId, ...t, defaultFormat: 'A4' },
      });
    }
  }

  // 6. Vendedor exclusivo de Librería
  const sellerHash = await bcrypt.hash('libreria1234', 10);
  const seller = await prisma.user.upsert({
    where: { username: 'vendedor_libreria' },
    update: { businessId },
    create: {
      email: 'libreria@comercios.local',
      username: 'vendedor_libreria',
      fullName: 'Sofía Martínez (Librería)',
      passwordHash: sellerHash,
      role: UserRole.VENDEDOR,
      businessId,
      isActive: true,
    },
  });

  // 7. Categorías de librería
  const categoryNames = [
    'Cuadernos y Resmas',
    'Escritura',
    'Escolar y Oficina',
    'Artística',
  ];
  const catMap = new Map<string, string>();
  for (const name of categoryNames) {
    let cat = await prisma.category.findFirst({ where: { businessId, name } });
    if (!cat) {
      cat = await prisma.category.create({ data: { businessId, name } });
    }
    catMap.set(name, cat.id);
  }

  // 8. Proveedores de librería
  const suppliersSeed = [
    {
      name: 'Papelera Mayorista S.A.',
      cuit: '30611223344',
      phone: '11-4300-7788',
      email: 'ventas@papeleramayorista.com.ar',
      address: 'Av. Belgrano 2900, CABA',
    },
    {
      name: 'Distribuidora Escolar Argentina',
      cuit: '30699887766',
      phone: '11-4611-2233',
      email: 'pedidos@escolararg.com.ar',
      address: 'Av. Rivadavia 7100, CABA',
    },
  ];
  const supMap = new Map<string, string>();
  for (const s of suppliersSeed) {
    let sup = await prisma.supplier.findFirst({
      where: { businessId, cuit: s.cuit },
    });
    if (!sup) {
      sup = await prisma.supplier.create({ data: { businessId, ...s } });
    }
    supMap.set(s.name, sup.id);
  }

  // 9. Clientes de librería
  let genericCustomer = await prisma.customer.findFirst({
    where: { businessId, isGenericFinal: true },
  });
  if (!genericCustomer) {
    genericCustomer = await prisma.customer.create({
      data: {
        businessId,
        businessName: 'Consumidor Final',
        docType: DocIdentityType.SIN_IDENTIFICAR,
        docNumber: null,
        ivaCondition: IvaCondition.CONSUMIDOR_FINAL,
        isGenericFinal: true,
      },
    });
  }

  let colegioCustomer = await prisma.customer.findFirst({
    where: { businessId, docType: DocIdentityType.CUIT, docNumber: '30654321987' },
  });
  if (!colegioCustomer) {
    colegioCustomer = await prisma.customer.create({
      data: {
        businessId,
        businessName: 'Instituto Educativo San José',
        docType: DocIdentityType.CUIT,
        docNumber: '30654321987',
        ivaCondition: IvaCondition.EXENTO,
        fiscalAddress: 'Av. Callao 1150, CABA',
        phone: '11-4811-9000',
        creditLimit: 300000,
        currentBalance: 42500,
      },
    });
  }

  // 10. 15 productos realistas de librería
  const productsSeed = [
    {
      sku: 'LIB-001',
      barcode: '7793000000016',
      name: 'Resma Papel A4 75g x 500 Hojas',
      brand: 'Autor',
      category: 'Cuadernos y Resmas',
      supplier: 'Papelera Mayorista S.A.',
      cost: 6200,
      margin: 45,
      min: 15,
      stock: 48,
    },
    {
      sku: 'LIB-002',
      barcode: '7793000000023',
      name: 'Resma Papel Oficio 75g x 500 Hojas',
      brand: 'Boreal',
      category: 'Cuadernos y Resmas',
      supplier: 'Papelera Mayorista S.A.',
      cost: 7400,
      margin: 45,
      min: 10,
      stock: 25,
    },
    {
      sku: 'LIB-003',
      barcode: '7793000000030',
      name: 'Cuaderno Tapa Dura N°3 Rayado x 48 Hojas',
      brand: 'Rivadavia',
      category: 'Cuadernos y Resmas',
      supplier: 'Distribuidora Escolar Argentina',
      cost: 3800,
      margin: 50,
      min: 20,
      stock: 64,
    },
    {
      sku: 'LIB-004',
      barcode: '7793000000047',
      name: 'Cuaderno Universitario Espiralado A4 Cuadriculado 84h',
      brand: 'Avon',
      category: 'Cuadernos y Resmas',
      supplier: 'Distribuidora Escolar Argentina',
      cost: 2900,
      margin: 55,
      min: 20,
      stock: 14, // stock bajo
    },
    {
      sku: 'LIB-005',
      barcode: '7793000000054',
      name: 'Repuesto Escolar N°3 Rayado x 480 Hojas',
      brand: 'Éxito',
      category: 'Cuadernos y Resmas',
      supplier: 'Papelera Mayorista S.A.',
      cost: 11200,
      margin: 42,
      min: 8,
      stock: 22,
    },
    {
      sku: 'LIB-006',
      barcode: '7793000000061',
      name: 'Bolígrafo Cristal Trazo Fino Azul',
      brand: 'Bic',
      category: 'Escritura',
      supplier: 'Distribuidora Escolar Argentina',
      cost: 420,
      margin: 70,
      min: 50,
      stock: 180,
    },
    {
      sku: 'LIB-007',
      barcode: '7793000000078',
      name: 'Bolígrafo Cristal Trazo Medio Negro',
      brand: 'Bic',
      category: 'Escritura',
      supplier: 'Distribuidora Escolar Argentina',
      cost: 420,
      margin: 70,
      min: 50,
      stock: 165,
    },
    {
      sku: 'LIB-008',
      barcode: '7793000000085',
      name: 'Resaltador Pastel Pack x 4 Colores',
      brand: 'Trabi',
      category: 'Escritura',
      supplier: 'Distribuidora Escolar Argentina',
      cost: 3400,
      margin: 55,
      min: 12,
      stock: 32,
    },
    {
      sku: 'LIB-009',
      barcode: '7793000000092',
      name: 'Lápices de Colores Largos x 12 Unidades',
      brand: 'Faber-Castell',
      category: 'Artística',
      supplier: 'Distribuidora Escolar Argentina',
      cost: 4600,
      margin: 50,
      min: 12,
      stock: 36,
    },
    {
      sku: 'LIB-010',
      barcode: '7793000000108',
      name: 'Marcadores Fibrones Lavables x 10 Colores',
      brand: 'Faber-Castell',
      category: 'Artística',
      supplier: 'Distribuidora Escolar Argentina',
      cost: 5100,
      margin: 50,
      min: 10,
      stock: 8, // stock bajo
    },
    {
      sku: 'LIB-011',
      barcode: '7793000000115',
      name: 'Carpeta Escolar 3 Anillos N°3 Fibra Negra',
      brand: 'FW',
      category: 'Escolar y Oficina',
      supplier: 'Papelera Mayorista S.A.',
      cost: 4900,
      margin: 48,
      min: 10,
      stock: 28,
    },
    {
      sku: 'LIB-012',
      barcode: '7793000000122',
      name: 'Abrochadora Metálica N°10 de Escritorio',
      brand: 'Maped',
      category: 'Escolar y Oficina',
      supplier: 'Papelera Mayorista S.A.',
      cost: 5800,
      margin: 48,
      min: 6,
      stock: 16,
    },
    {
      sku: 'LIB-013',
      barcode: '7793000000139',
      name: 'Tijera Escolar Punta Redondeada 13cm',
      brand: 'Maped',
      category: 'Escolar y Oficina',
      supplier: 'Distribuidora Escolar Argentina',
      cost: 2100,
      margin: 55,
      min: 12,
      stock: 34,
    },
    {
      sku: 'LIB-014',
      barcode: '7793000000146',
      name: 'Adhesivo Vinílico Blanco x 250g',
      brand: 'Voligoma',
      category: 'Escolar y Oficina',
      supplier: 'Distribuidora Escolar Argentina',
      cost: 2700,
      margin: 55,
      min: 12,
      stock: 29,
    },
    {
      sku: 'LIB-015',
      barcode: '7793000000153',
      name: 'Block de Dibujo N°5 Blanco x 24 Hojas',
      brand: 'El Nene',
      category: 'Artística',
      supplier: 'Papelera Mayorista S.A.',
      cost: 2400,
      margin: 55,
      min: 15,
      stock: 40,
    },
  ];

  const createdProducts: Array<{ id: string; sku: string; name: string; salePrice: number }> = [];
  for (const item of productsSeed) {
    const salePrice = Math.round(item.cost * (1 + item.margin / 100) * 100) / 100;
    let prod = await prisma.product.findFirst({
      where: { businessId, sku: item.sku },
    });
    if (!prod) {
      prod = await prisma.product.create({
        data: {
          businessId,
          sku: item.sku,
          barcode: item.barcode,
          name: item.name,
          brand: item.brand,
          categoryId: catMap.get(item.category) ?? null,
          costPrice: item.cost,
          marginPercent: item.margin,
          salePrice,
          ivaRate: 21,
          minStock: item.min,
        },
      });

      await prisma.stockBalance.create({
        data: {
          productId: prod.id,
          warehouseId: warehouse.id,
          quantity: item.stock,
        },
      });

      await prisma.stockMovement.create({
        data: {
          productId: prod.id,
          warehouseId: warehouse.id,
          type: StockMovementType.PURCHASE_IN,
          quantityDelta: item.stock,
          balanceAfter: item.stock,
          unitCost: item.cost,
          reason: 'Stock inicial Librería',
          userId: admin.id,
        },
      });

      const supId = supMap.get(item.supplier);
      if (supId) {
        await prisma.productSupplier.create({
          data: {
            productId: prod.id,
            supplierId: supId,
            costPrice: item.cost,
            isPrimary: true,
          },
        });
      }
    }
    createdProducts.push({
      id: prod.id,
      sku: prod.sku,
      name: prod.name,
      salePrice: Number(prod.salePrice),
    });
  }

  // 11. 2 ventas de ejemplo para hoy en Librería (para ver actividad en /monitor)
  const sampleDocs = [
    {
      key: `libreria-demo-${todayStr}-1`,
      num: 1,
      hour: '10:30:00',
      customer: genericCustomer,
      method: PaymentMethod.EFECTIVO,
      items: [
        { p: createdProducts[0], qty: 2 },
        { p: createdProducts[5], qty: 5 },
      ],
    },
    {
      key: `libreria-demo-${todayStr}-2`,
      num: 2,
      hour: '14:15:00',
      customer: colegioCustomer,
      method: PaymentMethod.TRANSFERENCIA,
      items: [
        { p: createdProducts[2], qty: 4 },
        { p: createdProducts[8], qty: 3 },
      ],
    },
  ];

  for (const s of sampleDocs) {
    const exists = await prisma.document.findUnique({
      where: { idempotencyKey: s.key },
    });
    if (exists) continue;

    const rows = s.items.map(({ p, qty }) => ({
      productId: p.id,
      skuSnapshot: p.sku,
      nameSnapshot: p.name,
      quantity: qty,
      unitPrice: p.salePrice,
      netUnitPrice: p.salePrice,
      ivaRate: 0,
      ivaAmount: 0,
      lineNetTotal: Math.round(p.salePrice * qty * 100) / 100,
      lineTotal: Math.round(p.salePrice * qty * 100) / 100,
    }));
    const total =
      Math.round(rows.reduce((sum, r) => sum + r.lineTotal, 0) * 100) / 100;

    await prisma.document.create({
      data: {
        businessId,
        idempotencyKey: s.key,
        type: DocumentType.FACTURA_C,
        status: DocumentStatus.AUTORIZADO,
        pointOfSale: 1,
        number: s.num,
        issueDate: new Date(`${todayStr}T${s.hour}.000-03:00`),
        customerId: s.customer.id,
        customerName: s.customer.businessName,
        customerDocType: s.customer.docType,
        customerDocNum: s.customer.docNumber,
        customerIvaCond: s.customer.ivaCondition,
        customerAddress: s.customer.fiscalAddress,
        subtotalNet: total,
        ivaTotal: 0,
        discountTotal: 0,
        totalAmount: total,
        affectsStock: true,
        userId: seller.id,
        items: { create: rows },
        payments: { create: [{ method: s.method, amount: total }] },
        arcaAuth: {
          create: {
            environment: ArcaEnvironment.MOCK,
            cbteTipo: 11,
            pointOfSale: 1,
            cbteNro: s.num,
            cae: `7652000000000${s.num}`,
            caeExpirationDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
          },
        },
      },
    });
  }

  // 12. Parte Diario de hoy abierto para Librería
  const existingDr = await prisma.dailyReport.findFirst({
    where: { businessId, reportDate: todayStr },
  });
  if (!existingDr) {
    await prisma.dailyReport.create({
      data: {
        businessId,
        reportDate: todayStr,
        status: DailyReportStatus.OPEN,
        openingBalance: 25000,
        expectedCash: 46550,
        salesCount: 2,
        invoicesTotal: 67890,
        netSalesTotal: 67890,
        cashSalesTotal: 21550,
        transferSalesTotal: 46340,
        openedById: seller.id,
        notes: 'Apertura librería',
      },
    });
  }

  console.log(
    `Comercio creado: "${business.name}" (${business.code}) | Vendedor: vendedor_libreria / libreria1234 | 15 productos y 2 ventas de ejemplo.`,
  );
}

main()
  .catch((err) => {
    console.error('Error creando comercio librería:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

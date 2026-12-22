import {
  ArcaEnvironment,
  CashMovementType,
  DailyReportStatus,
  DocumentStatus,
  DocumentType,
  PaymentMethod,
  PrismaClient,
} from '@prisma/client';

const prisma = new PrismaClient();

function getTodayArgentinaDate(): string {
  const now = new Date();
  const ar = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  return ar.toISOString().slice(0, 10);
}

function getYesterdayDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00.000-03:00`);
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

async function main() {
  const todayStr = getTodayArgentinaDate();
  const yesterdayStr = getYesterdayDate(todayStr);

  const admin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
  if (!admin) {
    throw new Error('No se encontró usuario ADMIN.');
  }

  const customers = await prisma.customer.findMany({ take: 10 });
  if (customers.length === 0) {
    throw new Error('No se encontraron clientes en la base de datos.');
  }

  const genericCustomer =
    customers.find((c) => c.isGenericFinal) ?? customers[0];
  const namedCustomers = customers.filter((c) => !c.isGenericFinal);
  const custA = namedCustomers[0] ?? genericCustomer;
  const custB = namedCustomers[1] ?? custA;
  const custC = namedCustomers[2] ?? genericCustomer;

  const products = await prisma.product.findMany({
    where: { isActive: true },
    take: 12,
    orderBy: { sku: 'asc' },
  });
  if (products.length < 4) {
    throw new Error('Se necesitan al menos 4 productos activos.');
  }

  // Obtener el mayor número usado por tipo en PV 1 para no colisionar con comprobantes existentes
  const nextNumberFor = async (type: DocumentType) => {
    const last = await prisma.document.findFirst({
      where: { pointOfSale: 1, type, number: { not: null } },
      orderBy: { number: 'desc' },
      select: { number: true },
    });
    return (last?.number ?? 900) + 1;
  };

  let nextFacturaC = await nextNumberFor(DocumentType.FACTURA_C);
  let nextRemito = await nextNumberFor(DocumentType.REMITO);
  let nextNcC = await nextNumberFor(DocumentType.NOTA_CREDITO_C);
  let nextPresupuesto = await nextNumberFor(DocumentType.PRESUPUESTO);

  const demoSales = [
    {
      key: `demo-parte-${todayStr}-sale-1`,
      hour: '09:15:00',
      type: DocumentType.FACTURA_C,
      status: DocumentStatus.AUTORIZADO,
      customer: genericCustomer,
      items: [
        { product: products[0], qty: 2 },
        { product: products[1], qty: 3 },
      ],
      payments: [{ method: PaymentMethod.EFECTIVO, ratio: 1 }],
      notes: 'Venta mostrador mañana',
      withArca: true,
    },
    {
      key: `demo-parte-${todayStr}-sale-2`,
      hour: '10:05:00',
      type: DocumentType.FACTURA_C,
      status: DocumentStatus.AUTORIZADO,
      customer: custC,
      items: [
        { product: products[2], qty: 1 },
        { product: products[3], qty: 2 },
      ],
      payments: [{ method: PaymentMethod.TRANSFERENCIA, ratio: 1 }],
      notes: 'Transferencia acreditada',
      withArca: true,
    },
    {
      key: `demo-parte-${todayStr}-sale-3`,
      hour: '10:40:00',
      type: DocumentType.FACTURA_C,
      status: DocumentStatus.AUTORIZADO,
      customer: custB,
      items: [
        { product: products[4 % products.length], qty: 2 },
        { product: products[5 % products.length], qty: 1 },
      ],
      payments: [
        { method: PaymentMethod.EFECTIVO, ratio: 0.4 },
        { method: PaymentMethod.TARJETA_DEBITO, ratio: 0.6 },
      ],
      notes: 'Pago combinado efectivo + débito',
      withArca: true,
    },
    {
      key: `demo-parte-${todayStr}-sale-4`,
      hour: '11:20:00',
      type: DocumentType.FACTURA_C,
      status: DocumentStatus.AUTORIZADO,
      customer: custA,
      items: [
        { product: products[6 % products.length], qty: 3 },
        { product: products[7 % products.length], qty: 2 },
      ],
      payments: [{ method: PaymentMethod.CUENTA_CORRIENTE, ratio: 1 }],
      notes: 'Retira personal de obra',
      withArca: true,
    },
    {
      key: `demo-parte-${todayStr}-sale-5`,
      hour: '12:05:00',
      type: DocumentType.REMITO,
      status: DocumentStatus.EMITIDO,
      customer: custB,
      items: [{ product: products[8 % products.length], qty: 2 }],
      payments: [{ method: PaymentMethod.TARJETA_CREDITO, ratio: 1 }],
      notes: 'Remito entrega en obra',
      withArca: false,
    },
    {
      key: `demo-parte-${todayStr}-sale-6`,
      hour: '12:30:00',
      type: DocumentType.NOTA_CREDITO_C,
      status: DocumentStatus.AUTORIZADO,
      customer: genericCustomer,
      items: [{ product: products[1], qty: 1 }],
      payments: [],
      notes: 'Devolución por cambio de medida',
      withArca: true,
    },
    {
      key: `demo-parte-${todayStr}-sale-7`,
      hour: '13:00:00',
      type: DocumentType.PRESUPUESTO,
      status: DocumentStatus.EMITIDO,
      customer: custA,
      items: [
        { product: products[9 % products.length], qty: 4 },
        { product: products[10 % products.length], qty: 2 },
      ],
      payments: [],
      notes: 'Presupuesto obra ampliación (no suma a caja)',
      withArca: false,
    },
  ];

  let createdDocs = 0;

  for (const s of demoSales) {
    const exists = await prisma.document.findUnique({
      where: { idempotencyKey: s.key },
    });
    if (exists) continue;

    const itemRows = s.items.map(({ product, qty }) => {
      const unitPrice = Math.max(Number(product.salePrice), 1500);
      const lineTotal = Math.round(unitPrice * qty * 100) / 100;
      return {
        productId: product.id,
        skuSnapshot: product.sku,
        nameSnapshot: product.name,
        quantity: qty,
        unitPrice,
        netUnitPrice: unitPrice,
        ivaRate: 0,
        ivaAmount: 0,
        lineNetTotal: lineTotal,
        lineTotal,
      };
    });

    const totalAmount =
      Math.round(itemRows.reduce((sum, r) => sum + r.lineTotal, 0) * 100) / 100;

    let remaining = totalAmount;
    const paymentRows = s.payments.map((p, idx) => {
      const amount =
        idx === s.payments.length - 1
          ? Math.round(remaining * 100) / 100
          : Math.round(totalAmount * p.ratio * 100) / 100;
      remaining -= amount;
      return {
        method: p.method,
        amount,
      };
    });

    let docNumber: number;
    if (s.type === DocumentType.FACTURA_C) docNumber = nextFacturaC++;
    else if (s.type === DocumentType.REMITO) docNumber = nextRemito++;
    else if (s.type === DocumentType.NOTA_CREDITO_C) docNumber = nextNcC++;
    else docNumber = nextPresupuesto++;

    const issueDate = new Date(`${todayStr}T${s.hour}.000-03:00`);

    await prisma.document.create({
      data: {
        idempotencyKey: s.key,
        type: s.type,
        status: s.status,
        pointOfSale: 1,
        number: docNumber,
        issueDate,
        customerId: s.customer.id,
        customerName: s.customer.businessName,
        customerDocType: s.customer.docType,
        customerDocNum: s.customer.docNumber,
        customerIvaCond: s.customer.ivaCondition,
        customerAddress: s.customer.fiscalAddress,
        subtotalNet: totalAmount,
        ivaTotal: 0,
        discountTotal: 0,
        totalAmount,
        affectsStock: s.type !== DocumentType.PRESUPUESTO,
        notes: s.notes,
        userId: admin.id,
        items: { create: itemRows },
        payments: { create: paymentRows },
        ...(s.withArca
          ? {
              arcaAuth: {
                create: {
                  environment: ArcaEnvironment.HOMOLOGACION,
                  cbteTipo: s.type === DocumentType.NOTA_CREDITO_C ? 13 : 11,
                  pointOfSale: 1,
                  cbteNro: docNumber,
                  cae: `7651${String(docNumber).padStart(10, '0')}`,
                  caeExpirationDate: new Date(
                    Date.now() + 10 * 24 * 60 * 60 * 1000,
                  ),
                },
              },
            }
          : {}),
      },
    });
    createdDocs++;
  }

  // Cobro de Cuenta Corriente de ejemplo para hoy
  const dayStart = new Date(`${todayStr}T00:00:00.000-03:00`);
  const dayEnd = new Date(`${todayStr}T23:59:59.999-03:00`);
  const existingPay = await prisma.customerPayment.findFirst({
    where: {
      createdAt: { gte: dayStart, lte: dayEnd },
      reference: `DEMO-PARTE-${todayStr}`,
    },
  });

  if (!existingPay) {
    const lastReceipt = await prisma.customerPayment.findFirst({
      orderBy: { receiptNumber: 'desc' },
      select: { receiptNumber: true },
    });
    await prisma.customerPayment.create({
      data: {
        receiptNumber: (lastReceipt?.receiptNumber ?? 100) + 1,
        customerId: custA.id,
        amount: 35000,
        method: PaymentMethod.EFECTIVO,
        reference: `DEMO-PARTE-${todayStr}`,
        notes: 'Cobro parcial de cuenta corriente (demo)',
        userId: admin.id,
        createdAt: new Date(`${todayStr}T11:45:00.000-03:00`),
      },
    });
  }

  // Parte Diario de hoy con fondo inicial + 2 movimientos manuales
  const todayReport = await prisma.dailyReport.upsert({
    where: { reportDate: todayStr },
    update: {
      openingBalance: 50000,
      notes: 'Jornada con ventas de ejemplo cargadas para probar el Parte Diario.',
    },
    create: {
      reportDate: todayStr,
      status: DailyReportStatus.OPEN,
      openingBalance: 50000,
      notes: 'Jornada con ventas de ejemplo cargadas para probar el Parte Diario.',
      openedById: admin.id,
    },
  });

  const existingMovements = await prisma.cashMovement.count({
    where: { dailyReportId: todayReport.id },
  });
  if (existingMovements === 0) {
    await prisma.cashMovement.createMany({
      data: [
        {
          dailyReportId: todayReport.id,
          type: CashMovementType.INCOME,
          amount: 10000,
          method: PaymentMethod.EFECTIVO,
          category: 'Cambio',
          description: 'Refuerzo de billetes chicos para caja',
          userId: admin.id,
          createdAt: new Date(`${todayStr}T08:45:00.000-03:00`),
        },
        {
          dailyReportId: todayReport.id,
          type: CashMovementType.EXPENSE,
          amount: 8500,
          method: PaymentMethod.EFECTIVO,
          category: 'Flete',
          description: 'Pago flete entrega de materiales',
          userId: admin.id,
          createdAt: new Date(`${todayStr}T11:10:00.000-03:00`),
        },
      ],
    });
  }

  // Parte Diario cerrado de ayer para que se vea el historial
  await prisma.dailyReport.upsert({
    where: { reportDate: yesterdayStr },
    update: {},
    create: {
      reportDate: yesterdayStr,
      status: DailyReportStatus.CLOSED,
      openingBalance: 45000,
      countedCash: 168200,
      expectedCash: 168200,
      cashDifference: 0,
      salesCount: 9,
      invoicesTotal: 245600,
      remitosTotal: 38400,
      creditNotesTotal: 0,
      budgetsCount: 2,
      netSalesTotal: 284000,
      cashSalesTotal: 112200,
      transferSalesTotal: 89500,
      debitSalesTotal: 46300,
      creditSalesTotal: 21000,
      currentAccountTotal: 15000,
      customerPaymentsTotal: 25000,
      customerPaymentsCash: 25000,
      manualIncomeTotal: 0,
      manualExpenseTotal: 14000,
      manualIncomeCash: 0,
      manualExpenseCash: 14000,
      notes: 'Cierre de ayer sin diferencias (ejemplo para historial).',
      openedById: admin.id,
      closedById: admin.id,
      closedAt: new Date(`${yesterdayStr}T19:30:00.000-03:00`),
    },
  });

  console.log(
    `Demo Parte Diario cargado: ${createdDocs} comprobantes nuevos para ${todayStr} + cobro Cta. Cte. + 2 movimientos de caja + cierre histórico de ${yesterdayStr}.`,
  );
}

main()
  .catch((err) => {
    console.error('Error cargando ventas de ejemplo:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

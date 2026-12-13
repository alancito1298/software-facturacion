import {
  ArcaEnvironment,
  DocIdentityType,
  DocumentType,
  EmitterIvaCondition,
  IvaCondition,
  PrismaClient,
  StockMovementType,
  UserRole,
} from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const adminPasswordHash = await bcrypt.hash('admin1234', 10);
  const sellerPasswordHash = await bcrypt.hash('vendedor1234', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@ferreteria.local' },
    update: {},
    create: {
      email: 'admin@ferreteria.local',
      username: 'admin',
      fullName: 'Administrador General',
      passwordHash: adminPasswordHash,
      role: UserRole.ADMIN,
    },
  });

  await prisma.user.upsert({
    where: { email: 'vendedor@ferreteria.local' },
    update: {},
    create: {
      email: 'vendedor@ferreteria.local',
      username: 'vendedor',
      fullName: 'Vendedor Mostrador',
      passwordHash: sellerPasswordHash,
      role: UserRole.VENDEDOR,
    },
  });

  const mainWarehouse = await prisma.warehouse.upsert({
    where: { code: 'MAIN' },
    update: {},
    create: {
      code: 'MAIN',
      name: 'Depósito Principal',
      isDefault: true,
    },
  });

  await prisma.fiscalConfig.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      cuit: '20111111112',
      businessName: 'Ferretería Demo S.R.L.',
      tradeName: 'Ferretería Central',
      ivaCondition: EmitterIvaCondition.RESPONSABLE_INSCRIPTO,
      fiscalAddress: 'Av. San Martín 1234, CABA',
      pointOfSale: 1,
      arcaEnvironment: ArcaEnvironment.MOCK,
      allowNegativeStock: false,
    },
  });

  const existingFinalCustomer = await prisma.customer.findFirst({
    where: { isGenericFinal: true },
  });

  if (!existingFinalCustomer) {
    await prisma.customer.create({
      data: {
        businessName: 'Consumidor Final',
        docType: DocIdentityType.SIN_IDENTIFICAR,
        docNumber: null,
        ivaCondition: IvaCondition.CONSUMIDOR_FINAL,
        isGenericFinal: true,
      },
    });
  }

  for (const type of [
    DocumentType.REMITO,
    DocumentType.PRESUPUESTO,
    DocumentType.NOTA_CREDITO_INTERNA,
    DocumentType.NOTA_DEBITO_INTERNA,
  ]) {
    await prisma.documentSequence.upsert({
      where: {
        pointOfSale_type: { pointOfSale: 1, type },
      },
      update: {},
      create: {
        pointOfSale: 1,
        type,
        lastNumber: 0,
      },
    });
  }

  // Categorías / Rubros
  const categoryNames = [
    'Bulonería y Fijaciones',
    'Herramientas Manuales',
    'Electricidad',
    'Plomería y Sanitarios',
    'Pinturería',
  ] as const;

  const categoryMap = new Map<string, string>();
  for (const name of categoryNames) {
    const cat = await prisma.category.upsert({
      where: { name },
      update: {},
      create: { name },
    });
    categoryMap.set(name, cat.id);
  }

  // Proveedores de ejemplo
  const suppliersSeed = [
    {
      name: 'Bulonera del Centro S.A.',
      cuit: '30500001735',
      phone: '11-4321-1000',
      email: 'ventas@buloneracentro.com.ar',
      address: 'Av. Warnes 1450, CABA',
    },
    {
      name: 'Herramientas del Sur S.R.L.',
      cuit: '30500010912',
      phone: '11-4555-2200',
      email: 'pedidos@herramientassur.com.ar',
      address: 'Av. Pavón 2890, Avellaneda',
    },
    {
      name: 'Electro Mayorista CABA S.A.',
      cuit: '30500031960',
      phone: '11-4800-3310',
      email: 'comercial@electromayorista.com.ar',
      address: 'Paraná 620, CABA',
    },
    {
      name: 'Sanitarios y Plomería Norte',
      cuit: '30500051163',
      phone: '11-4712-8890',
      email: 'ventas@plomerianorte.com.ar',
      address: 'Av. Maipú 1980, Vicente López',
    },
    {
      name: 'Pinturería Mayorista Argentina',
      cuit: '30500084541',
      phone: '11-4920-4400',
      email: 'pedidos@pinturasarg.com.ar',
      address: 'Av. Directorio 3100, CABA',
    },
  ];

  const supplierMap = new Map<string, string>();
  for (const s of suppliersSeed) {
    const sup = await prisma.supplier.upsert({
      where: { cuit: s.cuit },
      update: {},
      create: s,
    });
    supplierMap.set(s.name, sup.id);
  }

  // Clientes de ejemplo para probar Factura A, B y Cuenta Corriente
  const sampleCustomers = [
    {
      businessName: 'Constructora Obra Nueva S.R.L.',
      docType: DocIdentityType.CUIT,
      docNumber: '30709123456',
      ivaCondition: IvaCondition.RESPONSABLE_INSCRIPTO,
      fiscalAddress: 'Av. Córdoba 2340, CABA',
      phone: '11-5100-9900',
      email: 'compras@obranueva.com.ar',
      creditLimit: 500000,
    },
    {
      businessName: 'Carlos Gómez (Instalaciones Eléctricas)',
      docType: DocIdentityType.CUIT,
      docNumber: '20251234561',
      ivaCondition: IvaCondition.MONOTRIBUTISTA,
      fiscalAddress: 'Calle 14 N° 845, Berazategui',
      phone: '11-6234-5511',
      email: 'cgomez.electricidad@gmail.com',
      creditLimit: 150000,
    },
    {
      businessName: 'María Laura Fernández',
      docType: DocIdentityType.DNI,
      docNumber: '34567890',
      ivaCondition: IvaCondition.CONSUMIDOR_FINAL,
      fiscalAddress: 'Av. Rivadavia 5820, CABA',
      phone: '11-3900-1122',
      email: null,
      creditLimit: null,
    },
  ];

  for (const c of sampleCustomers) {
    await prisma.customer.upsert({
      where: {
        docType_docNumber: { docType: c.docType, docNumber: c.docNumber },
      },
      update: {},
      create: c,
    });
  }

  // Catálogo realista de ferretería (20 productos)
  const productsSeed = [
    // Bulonería y Fijaciones
    {
      sku: 'BUL-001',
      barcode: '7791000000018',
      name: 'Tornillo Autoperforante T1 8x1/2" Punta Aguja',
      brand: 'Tel',
      category: 'Bulonería y Fijaciones',
      costPrice: 35,
      marginPercent: 60,
      salePrice: 56,
      ivaRate: 21,
      minStock: 100,
      initialStock: 450,
      supplier: 'Bulonera del Centro S.A.',
      supplierSku: 'BC-T1-812',
    },
    {
      sku: 'BUL-002',
      barcode: '7791000000025',
      name: 'Tornillo Autoperforante T2 6x1" Punta Mecha',
      brand: 'Tel',
      category: 'Bulonería y Fijaciones',
      costPrice: 42,
      marginPercent: 60,
      salePrice: 67.2,
      ivaRate: 21,
      minStock: 100,
      initialStock: 380,
      supplier: 'Bulonera del Centro S.A.',
      supplierSku: 'BC-T2-610',
    },
    {
      sku: 'BUL-003',
      barcode: '7791000000032',
      name: 'Tarugo Nylon Fischer SX 8mm c/ Tope',
      brand: 'Fischer',
      category: 'Bulonería y Fijaciones',
      costPrice: 85,
      marginPercent: 55,
      salePrice: 131.75,
      ivaRate: 21,
      minStock: 80,
      initialStock: 50, // Stock bajo intencional para alerta
      supplier: 'Bulonera del Centro S.A.',
      supplierSku: 'FIS-SX8',
    },
    {
      sku: 'BUL-004',
      barcode: '7791000000049',
      name: 'Tarugo Nylon Económico 8mm c/ Tope',
      brand: 'Py',
      category: 'Bulonería y Fijaciones',
      costPrice: 48,
      marginPercent: 65,
      salePrice: 79.2,
      ivaRate: 21,
      minStock: 80,
      initialStock: 260,
      supplier: 'Bulonera del Centro S.A.',
      supplierSku: 'PY-T8',
    },

    // Herramientas Manuales
    {
      sku: 'HER-001',
      barcode: '7791000000056',
      name: 'Martillo Galponero Cabo Fibra de Vidrio 27mm',
      brand: 'Stanley',
      category: 'Herramientas Manuales',
      costPrice: 12500,
      marginPercent: 45,
      salePrice: 18125,
      ivaRate: 21,
      minStock: 5,
      initialStock: 14,
      supplier: 'Herramientas del Sur S.R.L.',
      supplierSku: 'ST-51-165',
    },
    {
      sku: 'HER-002',
      barcode: '7791000000063',
      name: 'Destornillador Phillips PH2 x 150mm Imantado',
      brand: 'Bremen',
      category: 'Herramientas Manuales',
      costPrice: 4100,
      marginPercent: 50,
      salePrice: 6150,
      ivaRate: 21,
      minStock: 8,
      initialStock: 22,
      supplier: 'Herramientas del Sur S.R.L.',
      supplierSku: 'BR-4012',
    },
    {
      sku: 'HER-003',
      barcode: '7791000000070',
      name: 'Pinza Universal Aislada 8" 1000V',
      brand: 'Bahco',
      category: 'Herramientas Manuales',
      costPrice: 18200,
      marginPercent: 40,
      salePrice: 25480,
      ivaRate: 21,
      minStock: 4,
      initialStock: 3, // Stock bajo
      supplier: 'Herramientas del Sur S.R.L.',
      supplierSku: 'BH-2628G',
    },
    {
      sku: 'HER-004',
      barcode: '7791000000087',
      name: 'Cinta Métrica Reforzada 5 Metros x 19mm',
      brand: 'Stanley',
      category: 'Herramientas Manuales',
      costPrice: 6400,
      marginPercent: 50,
      salePrice: 9600,
      ivaRate: 21,
      minStock: 6,
      initialStock: 18,
      supplier: 'Herramientas del Sur S.R.L.',
      supplierSku: 'ST-30-696',
    },
    {
      sku: 'HER-005',
      barcode: '7791000000094',
      name: 'Llave Francesa Ajustable 10" Cromada',
      brand: 'Bremen',
      category: 'Herramientas Manuales',
      costPrice: 10800,
      marginPercent: 45,
      salePrice: 15660,
      ivaRate: 21,
      minStock: 4,
      initialStock: 11,
      supplier: 'Herramientas del Sur S.R.L.',
      supplierSku: 'BR-3910',
    },

    // Electricidad
    {
      sku: 'ELE-001',
      barcode: '7791000000100',
      name: 'Llave Termomagnética Bipolar 2x16A Curva C',
      brand: 'Sica',
      category: 'Electricidad',
      costPrice: 8900,
      marginPercent: 45,
      salePrice: 12905,
      ivaRate: 21,
      minStock: 10,
      initialStock: 28,
      supplier: 'Electro Mayorista CABA S.A.',
      supplierSku: 'SIC-216C',
    },
    {
      sku: 'ELE-002',
      barcode: '7791000000117',
      name: 'Llave Termomagnética Bipolar 2x16A Easy9',
      brand: 'Schneider',
      category: 'Electricidad',
      costPrice: 11800,
      marginPercent: 40,
      salePrice: 16520,
      ivaRate: 21,
      minStock: 8,
      initialStock: 15,
      supplier: 'Electro Mayorista CABA S.A.',
      supplierSku: 'SCH-EZ9-216',
    },
    {
      sku: 'ELE-003',
      barcode: '7791000000124',
      name: 'Cinta Aisladora PVC Negra 19mm x 20m',
      brand: '3M Tacsa',
      category: 'Electricidad',
      costPrice: 1450,
      marginPercent: 60,
      salePrice: 2320,
      ivaRate: 21,
      minStock: 20,
      initialStock: 65,
      supplier: 'Electro Mayorista CABA S.A.',
      supplierSku: 'TAC-20N',
    },
    {
      sku: 'ELE-004',
      barcode: '7791000000131',
      name: 'Lámpara LED Bulbo E27 12W Luz Fría',
      brand: 'Philips',
      category: 'Electricidad',
      costPrice: 2200,
      marginPercent: 55,
      salePrice: 3410,
      ivaRate: 21,
      minStock: 15,
      initialStock: 42,
      supplier: 'Electro Mayorista CABA S.A.',
      supplierSku: 'PHI-LED12F',
    },
    {
      sku: 'ELE-005',
      barcode: '7791000000148',
      name: 'Prolongador Zapatilla 5 Tomas c/ Térmica 1.5m',
      brand: 'Cambre',
      category: 'Electricidad',
      costPrice: 9200,
      marginPercent: 45,
      salePrice: 13340,
      ivaRate: 21,
      minStock: 6,
      initialStock: 4, // Stock bajo
      supplier: 'Electro Mayorista CABA S.A.',
      supplierSku: 'CAM-Z5T',
    },

    // Plomería y Sanitarios
    {
      sku: 'PLO-001',
      barcode: '7791000000155',
      name: 'Cinta Teflón Alta Densidad 3/4" x 20m',
      brand: 'Latyn',
      category: 'Plomería y Sanitarios',
      costPrice: 950,
      marginPercent: 65,
      salePrice: 1567.5,
      ivaRate: 21,
      minStock: 25,
      initialStock: 90,
      supplier: 'Sanitarios y Plomería Norte',
      supplierSku: 'LAT-TEF34',
    },
    {
      sku: 'PLO-002',
      barcode: '7791000000162',
      name: 'Flexible Mallado Acero Inox 1/2" x 40cm',
      brand: 'FV',
      category: 'Plomería y Sanitarios',
      costPrice: 5400,
      marginPercent: 50,
      salePrice: 8100,
      ivaRate: 21,
      minStock: 10,
      initialStock: 24,
      supplier: 'Sanitarios y Plomería Norte',
      supplierSku: 'FV-FLEX40',
    },
    {
      sku: 'PLO-003',
      barcode: '7791000000179',
      name: 'Llave de Paso Esférica Bronce 1/2" Mariposa',
      brand: 'Dema',
      category: 'Plomería y Sanitarios',
      costPrice: 7800,
      marginPercent: 45,
      salePrice: 11310,
      ivaRate: 21,
      minStock: 8,
      initialStock: 19,
      supplier: 'Sanitarios y Plomería Norte',
      supplierSku: 'DEM-ESF12',
    },

    // Pinturería
    {
      sku: 'PIN-001',
      barcode: '7791000000186',
      name: 'Látex Interior Mate Blanco x 4 Litros',
      brand: 'Alba',
      category: 'Pinturería',
      costPrice: 24500,
      marginPercent: 38,
      salePrice: 33810,
      ivaRate: 21,
      minStock: 6,
      initialStock: 12,
      supplier: 'Pinturería Mayorista Argentina',
      supplierSku: 'ALB-LAT4B',
    },
    {
      sku: 'PIN-002',
      barcode: '7791000000193',
      name: 'Látex Interior Profesional Blanco x 4 Litros',
      brand: 'Tersuave',
      category: 'Pinturería',
      costPrice: 21000,
      marginPercent: 40,
      salePrice: 29400,
      ivaRate: 21,
      minStock: 6,
      initialStock: 16,
      supplier: 'Pinturería Mayorista Argentina',
      supplierSku: 'TER-LAT4B',
    },
    {
      sku: 'PIN-003',
      barcode: '7791000000209',
      name: 'Rodillo Lana Sintética Antigota 22cm c/ Mango',
      brand: 'El Galgo',
      category: 'Pinturería',
      costPrice: 5200,
      marginPercent: 50,
      salePrice: 7800,
      ivaRate: 21,
      minStock: 8,
      initialStock: 5, // Stock bajo
      supplier: 'Pinturería Mayorista Argentina',
      supplierSku: 'GAL-ROD22',
    },
  ];

  const productMap = new Map<string, string>();
  let createdCount = 0;

  for (const item of productsSeed) {
    const existing = await prisma.product.findUnique({
      where: { sku: item.sku },
    });

    const product =
      existing ??
      (await prisma.product.create({
        data: {
          sku: item.sku,
          barcode: item.barcode,
          name: item.name,
          brand: item.brand,
          categoryId: categoryMap.get(item.category) ?? null,
          costPrice: item.costPrice,
          marginPercent: item.marginPercent,
          salePrice: item.salePrice,
          ivaRate: item.ivaRate,
          minStock: item.minStock,
        },
      }));

    if (!existing) {
      createdCount++;
      await prisma.stockBalance.upsert({
        where: {
          productId_warehouseId: {
            productId: product.id,
            warehouseId: mainWarehouse.id,
          },
        },
        update: {},
        create: {
          productId: product.id,
          warehouseId: mainWarehouse.id,
          quantity: item.initialStock,
        },
      });

      await prisma.stockMovement.create({
        data: {
          productId: product.id,
          warehouseId: mainWarehouse.id,
          type: StockMovementType.PURCHASE_IN,
          quantityDelta: item.initialStock,
          balanceAfter: item.initialStock,
          unitCost: item.costPrice,
          reason: 'Carga inicial de stock de ferretería (seed)',
          userId: admin.id,
        },
      });
    }

    productMap.set(item.sku, product.id);

    const supplierId = supplierMap.get(item.supplier);
    if (supplierId) {
      await prisma.productSupplier.upsert({
        where: {
          productId_supplierId: { productId: product.id, supplierId },
        },
        update: {},
        create: {
          productId: product.id,
          supplierId,
          supplierSku: item.supplierSku,
          costPrice: item.costPrice,
          isPrimary: true,
        },
      });
    }
  }

  // Equivalencias entre productos alternativos
  const equivalencePairs: Array<[string, string, string]> = [
    ['BUL-003', 'BUL-004', 'Misma medida 8mm — alternativa económica'],
    ['ELE-001', 'ELE-002', 'Misma térmica 2x16A curva C — marca alternativa'],
    ['PIN-001', 'PIN-002', 'Látex blanco interior 4L — marca alternativa'],
  ];

  for (const [skuA, skuB, notes] of equivalencePairs) {
    const idA = productMap.get(skuA);
    const idB = productMap.get(skuB);
    if (idA && idB) {
      await prisma.productEquivalence.upsert({
        where: {
          productId_equivalentProductId: {
            productId: idA,
            equivalentProductId: idB,
          },
        },
        update: {},
        create: {
          productId: idA,
          equivalentProductId: idB,
          notes,
        },
      });
    }
  }

  console.log(
    `Seed completado. Admin: ${admin.email} | Productos nuevos creados: ${createdCount} (total catálogo seed: ${productsSeed.length})`,
  );
}

main()
  .catch((err) => {
    console.error('Error ejecutando seed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

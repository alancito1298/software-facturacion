import { PrismaClient, UserRole } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // 1. Crear o recuperar el comercio principal con datos del perfil fiscal activo
  const activeFiscal = await prisma.fiscalConfig.findFirst({
    where: { isActive: true },
    orderBy: { updatedAt: 'desc' },
  });

  const primaryBusiness = await prisma.business.upsert({
    where: { code: 'PRINCIPAL' },
    update: {},
    create: {
      code: 'PRINCIPAL',
      name: activeFiscal?.tradeName || activeFiscal?.businessName || 'Ferretería Central',
      cuit: activeFiscal?.cuit ?? null,
      address: activeFiscal?.fiscalAddress ?? 'Av. San Martín 1234',
      isActive: true,
    },
  });

  const businessId = primaryBusiness.id;

  // 2. Asignar todos los registros existentes sin businessId al comercio principal
  await Promise.all([
    prisma.fiscalConfig.updateMany({
      where: { businessId: null },
      data: { businessId },
    }),
    prisma.documentSequence.updateMany({
      where: { businessId: null },
      data: { businessId },
    }),
    prisma.category.updateMany({
      where: { businessId: null },
      data: { businessId },
    }),
    prisma.product.updateMany({
      where: { businessId: null },
      data: { businessId },
    }),
    prisma.supplier.updateMany({
      where: { businessId: null },
      data: { businessId },
    }),
    prisma.warehouse.updateMany({
      where: { businessId: null },
      data: { businessId },
    }),
    prisma.customer.updateMany({
      where: { businessId: null },
      data: { businessId },
    }),
    prisma.customerPayment.updateMany({
      where: { businessId: null },
      data: { businessId },
    }),
    prisma.document.updateMany({
      where: { businessId: null },
      data: { businessId },
    }),
    prisma.documentTemplate.updateMany({
      where: { businessId: null },
      data: { businessId },
    }),
    prisma.dailyReport.updateMany({
      where: { businessId: null },
      data: { businessId },
    }),
    // Vincular vendedores existentes al comercio principal (ADMIN queda global)
    prisma.user.updateMany({
      where: { role: UserRole.VENDEDOR, businessId: null },
      data: { businessId },
    }),
  ]);

  console.log(
    `Backfill multi-tenant completado. Comercio principal: "${primaryBusiness.name}" (${primaryBusiness.id})`,
  );
}

main()
  .catch((err) => {
    console.error('Error en backfill multi-tenant:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

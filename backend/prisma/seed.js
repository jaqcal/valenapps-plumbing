const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();

function boolFromEnv(name) {
  return String(process.env[name] || '').trim().toLowerCase() === 'true';
}

async function main() {
  const isProduction = process.env.NODE_ENV === 'production';
  const superAdminEmail = String(process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
  const superAdminPassword = String(process.env.SUPER_ADMIN_PASSWORD || '');
  const resetSuperAdminPassword = boolFromEnv('SUPER_ADMIN_RESET_PASSWORD');
  const resetConfirmation = String(process.env.SUPER_ADMIN_RESET_CONFIRM || '').trim();

  if (isProduction && resetSuperAdminPassword && resetConfirmation !== 'RESET_PRODUCTION_SUPER_ADMIN_PASSWORD') {
    throw new Error(
      'Production super admin password resets require SUPER_ADMIN_RESET_CONFIRM=RESET_PRODUCTION_SUPER_ADMIN_PASSWORD',
    );
  }

  if (superAdminEmail && superAdminPassword) {
    const internalCompany = await prisma.company.upsert({
      where: { id: 'valen-internal' },
      update: { name: 'Valen Apps Internal' },
      create: {
        id: 'valen-internal',
        name: 'Valen Apps Internal',
      },
    });
    const hashedPassword = await bcrypt.hash(superAdminPassword, 10);

    await prisma.user.upsert({
      where: { email: superAdminEmail },
      update: {
        companyId: internalCompany.id,
        ...(resetSuperAdminPassword ? { password: hashedPassword } : {}),
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
        approvedAt: new Date(),
      },
      create: {
        companyId: internalCompany.id,
        email: superAdminEmail,
        password: hashedPassword,
        firstName: process.env.SUPER_ADMIN_FIRST_NAME || 'Valen',
        lastName: process.env.SUPER_ADMIN_LAST_NAME || 'Admin',
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
        approvedAt: new Date(),
      },
    });
  }

  const seedDemoData = !isProduction || boolFromEnv('SEED_DEMO_DATA');
  if (!seedDemoData) return;

  const company = await prisma.company.upsert({
    where: { id: 'seed-company' },
    update: {},
    create: {
      id: 'seed-company',
      name: 'Valen Plumbing Demo',
    },
  });

  await prisma.customer.createMany({
    data: [
      { companyId: company.id, name: 'Mason Residence', plan: 'None', equipment: 'Tankless water heater, hose bibs', lastVisit: 'Feb 18', balance: '$0', rating: 'A' },
      { companyId: company.id, name: 'Bright Dental', plan: 'Commercial PM', equipment: 'Backflow assembly, restroom fixtures', lastVisit: 'Mar 22', balance: '$475', rating: 'A+' },
      { companyId: company.id, name: 'Cal Coast Fitness', plan: 'Quarterly PM', equipment: 'Locker room drains, water heaters', lastVisit: 'Today', balance: '$0', rating: 'B' },
      { companyId: company.id, name: 'Harbor Coffee', plan: 'None', equipment: 'Grease trap, espresso supply line', lastVisit: 'Today', balance: '$225', rating: 'A' }
    ],
    skipDuplicates: true,
  });
}
main().finally(() => prisma.$disconnect());

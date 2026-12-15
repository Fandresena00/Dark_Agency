import { NestFactory } from '@nestjs/core';
import 'dotenv/config';
import { AppModule } from '../app.module.js';
import { UserRole } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PasswordService } from './services/password.service.js';

const username = (
  process.env.BOOTSTRAP_SUPER_ADMIN_USERNAME ?? 'super_admin_shadow'
)
  .trim()
  .toLowerCase();
const email = process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD;
if (
  !/^[a-z0-9_]{3,32}$/.test(username) ||
  !password ||
  password.length < 16 ||
  password.startsWith('replace-with-')
) {
  throw new Error(
    'Set a valid BOOTSTRAP_SUPER_ADMIN_USERNAME and a BOOTSTRAP_SUPER_ADMIN_PASSWORD of at least 16 characters',
  );
}

const app = await NestFactory.createApplicationContext(AppModule);
try {
  const prisma = app.get(PrismaService);
  const existing = await prisma.user.findFirst({
    where: { role: UserRole.SUPER_ADMIN },
  });
  if (existing)
    throw new Error(
      'A SUPER_ADMIN account already exists; bootstrap is single-use',
    );
  const passwordHash = await app.get(PasswordService).hash(password);
  await prisma.user.create({
    data: {
      name: process.env.BOOTSTRAP_SUPER_ADMIN_NAME ?? 'Super Admin',
      username,
      email: email || null,
      passwordHash,
      role: UserRole.SUPER_ADMIN,
      isActive: true,
      activatedAt: new Date(),
    },
  });
  console.log('Created the unique SUPER_ADMIN account.');
} finally {
  await app.close();
}

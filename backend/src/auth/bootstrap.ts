import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { UserRole } from '../generated/prisma/enums.js';
import { AppModule } from '../app.module.js';
import { PasswordService } from './services/password.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const email = process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD;
if (!email || !password || password.length < 16) {
  throw new Error(
    'Set BOOTSTRAP_SUPER_ADMIN_EMAIL and a BOOTSTRAP_SUPER_ADMIN_PASSWORD of at least 16 characters',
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
      email,
      name: process.env.BOOTSTRAP_SUPER_ADMIN_NAME ?? 'Super Admin',
      passwordHash,
      role: UserRole.SUPER_ADMIN,
      isActive: true,
      activatedAt: new Date(),
    },
  });
  console.log(`Created the unique SUPER_ADMIN account: ${email}`);
} finally {
  await app.close();
}

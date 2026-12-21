import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export function encryptTelegramSession(config: ConfigService, value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(config), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted]
    .map((part) => part.toString('base64url'))
    .join('.');
}

export function decryptTelegramSession(config: ConfigService, value: string) {
  const [iv, authTag, encrypted] = value
    .split('.')
    .map((part) => Buffer.from(part, 'base64url'));
  if (!iv || !authTag || !encrypted || iv.length !== 12 || authTag.length !== 16) {
    throw new ServiceUnavailableException('Session Telegram stockée invalide.');
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', encryptionKey(config), iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    throw new ServiceUnavailableException(
      'Impossible de déchiffrer la session Telegram. Vérifiez TELEGRAM_SESSION_KEY.',
    );
  }
}

function encryptionKey(config: ConfigService) {
  const configuredKey = config.get<string>('TELEGRAM_SESSION_KEY');
  if (!configuredKey) {
    throw new ServiceUnavailableException(
      'Configurez TELEGRAM_SESSION_KEY avec une clé aléatoire de 32 octets encodée en base64.',
    );
  }
  const key = Buffer.from(configuredKey, 'base64');
  if (key.length !== 32) {
    throw new ServiceUnavailableException(
      'TELEGRAM_SESSION_KEY doit décoder exactement 32 octets.',
    );
  }
  return key;
}

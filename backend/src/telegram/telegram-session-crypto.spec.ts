import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  decryptTelegramSession,
  encryptTelegramSession,
} from './telegram-session-crypto.js';

function config(values: Record<string, string>) {
  return { get: vi.fn((key: string) => values[key]) } as unknown as ConfigService;
}

describe('Telegram session crypto', () => {
  it('round-trips a session with a valid 32-byte key', () => {
    const service = config({
      TELEGRAM_SESSION_KEY: Buffer.alloc(32, 7).toString('base64'),
    });
    const encrypted = encryptTelegramSession(service, 'telegram-session');

    expect(decryptTelegramSession(service, encrypted)).toBe('telegram-session');
  });

  it('rejects malformed encrypted sessions', () => {
    const service = config({
      TELEGRAM_SESSION_KEY: Buffer.alloc(32, 7).toString('base64'),
    });

    expect(() => decryptTelegramSession(service, 'invalid')).toThrow(
      ServiceUnavailableException,
    );
  });
});

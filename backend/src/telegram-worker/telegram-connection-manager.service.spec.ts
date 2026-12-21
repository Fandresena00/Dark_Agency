import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TelegramAccountLockService } from './telegram-account-lock.service.js';
import { TelegramConnectionManager } from './telegram-connection-manager.service.js';

describe('TelegramConnectionManager', () => {
  it('never opens a client for an account not owned by this Worker', async () => {
    const locks = { owns: vi.fn().mockReturnValue(false) };
    const manager = new TelegramConnectionManager(
      {} as ConfigService,
      locks as unknown as TelegramAccountLockService,
    );

    await expect(
      manager.connect({ id: 'account-id', sessionEncrypted: 'unused' }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(manager.get('account-id')).toBeUndefined();
  });
});

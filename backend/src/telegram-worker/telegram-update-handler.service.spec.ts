import { TelegramClient } from 'teleproto';
import { TelegramPersistenceManager } from './telegram-persistence-manager.service.js';
import { TelegramUpdateHandler } from './telegram-update-handler.service.js';

describe('TelegramUpdateHandler', () => {
  it('registers each update type once and removes the same handlers', () => {
    const persistence = {
      upsertMessage: vi.fn(),
      markEdited: vi.fn(),
      markDeleted: vi.fn(),
    };
    const client = {
      addEventHandler: vi.fn(),
      removeEventHandler: vi.fn(),
    };
    const handler = new TelegramUpdateHandler(
      persistence as unknown as TelegramPersistenceManager,
    );

    handler.attach('account-id', client as unknown as TelegramClient);
    handler.attach('account-id', client as unknown as TelegramClient);
    handler.detach('account-id', client as unknown as TelegramClient);

    expect(client.addEventHandler).toHaveBeenCalledTimes(3);
    expect(client.removeEventHandler).toHaveBeenCalledTimes(3);
  });
});

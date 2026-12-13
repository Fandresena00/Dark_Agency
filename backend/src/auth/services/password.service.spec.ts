import { PasswordService } from './password.service.js';
import { LoginDto } from '../dto/auth.dto.js';

describe('PasswordService', () => {
  const passwords = new PasswordService();

  it('hashes passwords and verifies only the matching value', async () => {
    const hash = await passwords.hash('a-long-test-password');

    expect(hash).toMatch(/^\$argon2id\$/);
    await expect(passwords.verify('a-long-test-password', hash)).resolves.toBe(
      true,
    );
    await expect(passwords.verify('another-password', hash)).resolves.toBe(
      false,
    );
  });

  it('performs a dummy verification when no account hash exists', async () => {
    await expect(
      passwords.verify('a-long-test-password', undefined),
    ).resolves.toBe(false);
  });
});

describe('LoginDto', () => {
  it('uses username as the login identifier', () => {
    const login = Object.assign(new LoginDto(), {
      username: 'super_admin_shadow',
      password: 'a-secure-password',
    });

    expect(login.username).toBe('super_admin_shadow');
    expect(login.password).toBe('a-secure-password');
    expect('email' in login).toBe(false);
  });
});

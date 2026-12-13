import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';

const DUMMY_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$k83l53Q2++hHmVyb3Aq5Mg$ENGIG/UEGC7hO5sdQrm5Ott3jxnwmrAex20yotHgiDo';

@Injectable()
export class PasswordService {
  hash(password: string) {
    return argon2.hash(password, { type: argon2.argon2id });
  }

  async verify(password: string, passwordHash?: string | null) {
    if (!passwordHash) {
      await argon2.verify(DUMMY_HASH, password).catch(() => false);
      return false;
    }
    return argon2.verify(passwordHash, password).catch(() => false);
  }
}

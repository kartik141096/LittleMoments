import { hashPassword, needsRehash, verifyPassword } from './password';

describe('password hashing (scrypt)', () => {
  it('hashes with embedded parameters and a random salt', async () => {
    const a = await hashPassword('correct horse battery');
    const b = await hashPassword('correct horse battery');
    expect(a).toMatch(/^scrypt\$15\$8\$1\$[\w-]{22}\$[\w-]{86}$/);
    expect(a).not.toEqual(b);
  });

  it('verifies the right password and rejects wrong ones', async () => {
    const h = await hashPassword('correct horse battery');
    await expect(verifyPassword('correct horse battery', h)).resolves.toBe(true);
    await expect(verifyPassword('correct horse batterz', h)).resolves.toBe(false);
    await expect(verifyPassword('', h)).resolves.toBe(false);
  });

  it('normalises Unicode so visually identical passwords match', async () => {
    const h = await hashPassword('café-password'); // precomposed é
    await expect(verifyPassword('café-password', h)).resolves.toBe(true); // e + combining accent
  });

  it('never throws on malformed hashes', async () => {
    await expect(verifyPassword('x', 'not-a-hash')).resolves.toBe(false);
    await expect(verifyPassword('x', 'scrypt$99$8$1$abc$def')).resolves.toBe(false);
    await expect(verifyPassword('x', 'scrypt$15$8$1$abc$')).resolves.toBe(false);
  });

  it('flags weaker hashes for upgrade', async () => {
    expect(needsRehash(await hashPassword('another password'))).toBe(false);
    expect(needsRehash('scrypt$14$8$1$a$b')).toBe(true);
    expect(needsRehash('bcrypt$whatever')).toBe(true);
  });
});

import {
  randomBytes,
  scrypt as nodeScrypt,
  timingSafeEqual,
} from 'node:crypto';

const keyLength = 64;
const parameters = { N: 16_384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const formatPrefix = '$scrypt$ln=14,r=8,p=1$';

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await deriveKey(password, salt);

  return `${formatPrefix}${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

export async function verifyPassword(
  password: string,
  encodedHash: string,
): Promise<boolean> {
  const [empty, algorithm, encodedParameters, encodedSalt, encodedValue] =
    encodedHash.split('$');

  if (
    empty !== '' ||
    algorithm !== 'scrypt' ||
    encodedParameters !== 'ln=14,r=8,p=1' ||
    !encodedSalt ||
    !encodedValue
  ) {
    return false;
  }

  const expected = Buffer.from(encodedValue, 'base64url');
  if (expected.length !== keyLength) {
    return false;
  }

  const actual = await deriveKey(
    password,
    Buffer.from(encodedSalt, 'base64url'),
  );

  return timingSafeEqual(actual, expected);
}

export function passwordNeedsRehash(encodedHash: string): boolean {
  return !encodedHash.startsWith(formatPrefix);
}

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    nodeScrypt(password, salt, keyLength, parameters, (error, derivedKey) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(derivedKey);
    });
  });
}

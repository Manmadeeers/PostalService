import { randomBytes } from 'node:crypto';
import AppDataSource from '/home/manmad/Desktop/PostalService/Api/src/database/data-source.ts';
import { UserSchema } from '/home/manmad/Desktop/PostalService/Api/src/database/schemas/user.schema.ts';
import { hashPassword } from '/home/manmad/Desktop/PostalService/Api/src/lib/password.ts';

const email = `admin.${randomBytes(5).toString('hex')}@postalservice.local`;
const password = `Postal!${randomBytes(18).toString('base64url')}`;

try {
  await AppDataSource.initialize();
  const user = await AppDataSource.getRepository(UserSchema).save({
    email,
    passwordHash: await hashPassword(password),
    emailVerifiedAt: new Date(),
    role: 'admin',
    fullName: 'System Administrator',
    address: null,
    phone: null,
    officeId: null,
  });
  console.log(JSON.stringify({ id: user.id, email, password }));
} finally {
  if (AppDataSource.isInitialized) await AppDataSource.destroy();
}

import { z } from 'zod';
import AppDataSource from '../database/data-source.js';
import { UserSchema } from '../database/schemas/user.schema.js';

const emailSchema = z.string().trim().toLowerCase().pipe(z.email());
const rawEmail = process.argv[2];

if (!rawEmail) {
  console.error('Usage: npm run user:promote-admin -- <registered-user-email>');
  process.exitCode = 1;
} else {
  const result = emailSchema.safeParse(rawEmail);

  if (!result.success) {
    console.error('A valid registered-user email address is required');
    process.exitCode = 1;
  } else {
    try {
      await AppDataSource.initialize();
      const repository = AppDataSource.getRepository(UserSchema);
      const user = await repository.findOneBy({ email: result.data });

      if (!user) {
        throw new Error('No user is registered with that email address');
      }
      if (!user.emailVerifiedAt) {
        throw new Error('The user must verify their email before promotion');
      }

      await repository.update({ id: user.id }, { role: 'admin' });
      console.log(`Promoted ${user.email} to admin`);
    } catch (error: unknown) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    } finally {
      if (AppDataSource.isInitialized) {
        await AppDataSource.destroy();
      }
    }
  }
}

import { DataSource } from 'typeorm';
import { environment } from '../config/environment.js';
import { CreateAuthenticationSchema1794860000000 } from './migrations/202611160001-CreateAuthenticationSchema.js';
import { AuthSessionSchema } from './schemas/auth-session.schema.js';
import { EmailVerificationTokenSchema } from './schemas/email-verification-token.schema.js';
import { PasswordResetTokenSchema } from './schemas/password-reset-token.schema.js';
import { UserSchema } from './schemas/user.schema.js';

const AppDataSource = new DataSource({
  type: 'postgres',
  url: environment.DATABASE_URL,
  installExtensions: false,
  uuidExtension: 'pgcrypto',
  entities: [
    UserSchema,
    AuthSessionSchema,
    EmailVerificationTokenSchema,
    PasswordResetTokenSchema,
  ],
  migrations: [CreateAuthenticationSchema1794860000000],
  migrationsTableName: 'typeorm_migrations',
  migrationsRun: false,
  migrationsTransactionMode: 'all',
  synchronize: false,
  logging: environment.NODE_ENV === 'development' ? ['error', 'warn'] : false,
});

export default AppDataSource;

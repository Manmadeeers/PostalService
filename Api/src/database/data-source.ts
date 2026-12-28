import { DataSource } from 'typeorm';
import { environment } from '../config/environment.js';
import { CreateAuthenticationSchema1794860000000 } from './migrations/202611160001-CreateAuthenticationSchema.js';
import { AddUserRoles1795377708000 } from './migrations/1795377708000-AddUserRoles.js';
import { AddUserProfiles1795379679000 } from './migrations/1795379679000-AddUserProfiles.js';
import { AddAdminOperations1795550000000 } from './migrations/1795550000000-AddAdminOperations.js';
import { AddPostalItems1795650000000 } from './migrations/1795650000000-AddPostalItems.js';
import { AddContractors1795750000000 } from './migrations/1795750000000-AddContractors.js';
import { AllowContractorReapplication1795760000000 } from './migrations/1795760000000-AllowContractorReapplication.js';
import { AddArrivalInCurrentMonth1796000000000 } from './migrations/1796000000000-AddArrivalInCurrentMonth.js';
import { AddWarehouses1796100000000 } from './migrations/1796100000000-AddWarehouses.js';
import { AddWarehousePostalWorkflow1796200000000 } from './migrations/1796200000000-AddWarehousePostalWorkflow.js';
import { EnforceOneWarehousePerCity1796300000000 } from './migrations/1796300000000-EnforceOneWarehousePerCity.js';
import { AllowZeroDistanceTariff1796400000000 } from './migrations/1796400000000-AllowZeroDistanceTariff.js';
import { RemoveEmailConfirmation1796500000000 } from './migrations/1796500000000-RemoveEmailConfirmation.js';
import { AuthSessionSchema } from './schemas/auth-session.schema.js';
import { PasswordResetTokenSchema } from './schemas/password-reset-token.schema.js';
import { PostOfficeSchema } from './schemas/post-office.schema.js';
import { PostalItemEventSchema } from './schemas/postal-item-event.schema.js';
import { PostalItemStatusSchema } from './schemas/postal-item-status.schema.js';
import { PostalItemTypeSchema } from './schemas/postal-item-type.schema.js';
import { PostalItemSchema } from './schemas/postal-item.schema.js';
import { UserSchema } from './schemas/user.schema.js';
import {
  ContractorApplicationSchema,
  ContractorFlightSchema,
  ContractorRouteSchema,
  ContractorSchema,
  ContractorTariffHistorySchema,
  NotificationSchema,
  RegularFlightTemplateSchema,
  TariffChangeRequestSchema,
} from './schemas/contractor.schema.js';

const AppDataSource = new DataSource({
  type: 'postgres',
  url: environment.DATABASE_URL,
  installExtensions: false,
  uuidExtension: 'pgcrypto',
  entities: [
    UserSchema,
    AuthSessionSchema,
    PasswordResetTokenSchema,
    PostOfficeSchema,
    PostalItemTypeSchema,
    PostalItemStatusSchema,
    PostalItemSchema,
    PostalItemEventSchema,
    ContractorApplicationSchema,
    ContractorSchema,
    ContractorRouteSchema,
    RegularFlightTemplateSchema,
    ContractorFlightSchema,
    TariffChangeRequestSchema,
    ContractorTariffHistorySchema,
    NotificationSchema,
  ],
  migrations: [
    CreateAuthenticationSchema1794860000000,
    AddUserRoles1795377708000,
    AddUserProfiles1795379679000,
    AddAdminOperations1795550000000,
    AddPostalItems1795650000000,
    AddContractors1795750000000,
    AllowContractorReapplication1795760000000,
    AddArrivalInCurrentMonth1796000000000,
    AddWarehouses1796100000000,
    AddWarehousePostalWorkflow1796200000000,
    EnforceOneWarehousePerCity1796300000000,
    AllowZeroDistanceTariff1796400000000,
    RemoveEmailConfirmation1796500000000,
  ],
  migrationsTableName: 'typeorm_migrations',
  migrationsRun: false,
  migrationsTransactionMode: 'all',
  synchronize: false,
  logging: environment.NODE_ENV === 'development' ? ['error', 'warn'] : false,
});

export default AppDataSource;

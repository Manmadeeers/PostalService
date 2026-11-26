import type { DataSource } from 'typeorm';
import { UserSchema, type User } from '../../database/schemas/user.schema.js';
import { AppError } from '../../lib/app-error.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import type { UpdateProfileInput } from './profile.schemas.js';

export class UserProfileService {
  constructor(private readonly dataSource: DataSource) {}

  async update(
    userId: string,
    input: UpdateProfileInput,
  ): Promise<AuthenticatedUser> {
    const repository = this.dataSource.getRepository(UserSchema);
    const updates: Partial<Pick<User, 'fullName' | 'address' | 'phone'>> = {};

    if (input.fullName !== undefined) {
      updates.fullName = input.fullName;
    }
    if (input.address !== undefined) {
      updates.address = input.address;
    }
    if (input.phone !== undefined) {
      updates.phone = input.phone;
    }

    await repository.update({ id: userId }, updates);
    const user = await repository.findOneBy({ id: userId });

    if (!user) {
      throw new AppError(404, 'User not found', 'USER_NOT_FOUND');
    }

    return toUserProfile(user);
  }
}

export function toUserProfile(user: User): AuthenticatedUser {
  return {
    id: user.id,
    email: user.email,
    emailVerified: user.emailVerifiedAt !== null,
    role: user.role,
    fullName: user.fullName,
    address: user.address,
    phone: user.phone,
    officeId: user.officeId,
  };
}

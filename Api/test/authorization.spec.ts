import type { Request, Response } from 'express';
import type { AppError } from '../src/lib/app-error.js';
import { requireAdmin, requireRole } from '../src/middleware/authorize.js';

const baseUser = {
  id: '5d4c7f11-1aa3-4e23-b61f-12fd63bf8971',
  email: 'user@example.com',
  sessionId: '8dadbe68-f0a1-40e3-bc12-b4174f4374ce',
};

describe('role authorization middleware', () => {
  it('denies a client access to an admin-only resource', () => {
    const next = vi.fn<(error?: unknown) => void>();

    requireAdmin(
      { user: { ...baseUser, role: 'client' } } as Request,
      {} as Response,
      next,
    );

    expect(next).toHaveBeenCalledOnce();
    expect(next.mock.calls[0]?.[0]).toMatchObject<
      Pick<AppError, 'statusCode' | 'code'>
    >({
      statusCode: 403,
      code: 'INSUFFICIENT_PERMISSIONS',
    });
  });

  it('allows an administrator through an admin-only resource', () => {
    const next = vi.fn<(error?: unknown) => void>();

    requireRole('admin')(
      { user: { ...baseUser, role: 'admin' } } as Request,
      {} as Response,
      next,
    );

    expect(next).toHaveBeenCalledWith();
  });

  it('allows warehouse operators through shared operator resources', () => {
    const next = vi.fn<(error?: unknown) => void>();

    requireRole('operator', 'warehouse_operator')(
      { user: { ...baseUser, role: 'warehouse_operator' } } as Request,
      {} as Response,
      next,
    );

    expect(next).toHaveBeenCalledWith();
  });
});

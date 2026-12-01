import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { SystemRoleCode } from '../../../shared/enums/role.enum.js';
import { RolesService } from './roles.service.js';

describe('RolesService permission editing', () => {
  const tx = { delete: vi.fn(), upsert: vi.fn() };
  const roleRepository = { findOne: vi.fn() };
  const permissionRepository = { findBy: vi.fn(), findOneBy: vi.fn() };
  const rolePermissionRepository = {
    delete: vi.fn(),
    manager: {
      transaction: vi.fn(async (work: (m: unknown) => Promise<void>) =>
        work({ getRepository: () => tx }),
      ),
    },
  };
  const service = Object.assign(
    Object.create(RolesService.prototype) as object,
    { roleRepository, permissionRepository, rolePermissionRepository },
  ) as unknown as RolesService;
  const role = (code: string, codes: string[]) => ({
    id: 'role-id',
    code,
    label: code,
    level: 50,
    isSystem: true,
    description: null,
    rolePermissions: codes.map((c) => ({ permission: { id: `p-${c}`, code: c } })),
  });

  beforeEach(() => vi.clearAllMocks());

  it('replaces the permission set in one transaction', async () => {
    roleRepository.findOne.mockResolvedValue(role('AUTHORITY', ['report:read']));
    permissionRepository.findBy.mockResolvedValue([
      { id: 'p1', code: 'report:read' },
      { id: 'p2', code: 'map:read' },
    ]);

    await service.replacePermissions('role-id', ['report:read', 'map:read', 'map:read']);

    expect(rolePermissionRepository.manager.transaction).toHaveBeenCalledOnce();
    expect(tx.delete).toHaveBeenCalledOnce();
    expect(tx.upsert).toHaveBeenCalledWith(
      [
        { roleId: 'role-id', permissionId: 'p1' },
        { roleId: 'role-id', permissionId: 'p2' },
      ],
      ['roleId', 'permissionId'],
    );
  });

  it('locks SUPER_ADMIN', async () => {
    roleRepository.findOne.mockResolvedValue(role(SystemRoleCode.SUPER_ADMIN, ['user:read']));
    await expect(service.replacePermissions('role-id', ['user:read'])).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.revokePermission('role-id', 'p-user:read')).rejects.toBeInstanceOf(ForbiddenException);
    expect(tx.delete).not.toHaveBeenCalled();
  });

  it('refuses to empty a role', async () => {
    roleRepository.findOne.mockResolvedValue(role('DRIVER', ['report:create']));
    await expect(service.replacePermissions('role-id', [])).rejects.toBeInstanceOf(ConflictException);
    await expect(service.revokePermission('role-id', 'p-report:create')).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects unknown permission codes', async () => {
    roleRepository.findOne.mockResolvedValue(role('DRIVER', ['report:create']));
    permissionRepository.findBy.mockResolvedValue([{ id: 'p1', code: 'report:create' }]);
    await expect(service.replacePermissions('role-id', ['report:create', 'nope:nope'])).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.delete).not.toHaveBeenCalled();
  });
});

import { SystemRoleCode } from '../../../shared/enums/role.enum.js';
import { RolesService } from './roles.service.js';

describe('RolesService administrator role grants', () => {
  it('adds required management grants to existing ADMIN roles without replacing grants', async () => {
    const requiredAdminPermissions = [
      'role:create',
      'role:read',
      'permission:read',
      'user:read',
      'user:assign_role',
    ];
    const adminRole = { id: 'admin-role', code: SystemRoleCode.ADMIN };
    const roleRepository = {
      upsert: vi.fn(),
      find: vi.fn().mockResolvedValue(
        Object.values(SystemRoleCode).map((code) =>
          code === SystemRoleCode.ADMIN
            ? adminRole
            : { id: `role-${code}`, code },
        ),
      ),
    };
    const permissionRepository = {
      upsert: vi.fn(),
      find: vi.fn().mockResolvedValue(
        requiredAdminPermissions.map((code) => ({
          id: `permission-${code}`,
          code,
        })),
      ),
    };
    const rolePermissionRepository = {
      count: vi.fn().mockResolvedValue(1),
      upsert: vi.fn(),
    };
    const service = Object.assign(
      Object.create(RolesService.prototype) as object,
      { roleRepository, permissionRepository, rolePermissionRepository },
    ) as RolesService;

    await service.ensureSystemRolesAndPermissions();

    expect(rolePermissionRepository.upsert).toHaveBeenCalledTimes(
      requiredAdminPermissions.length,
    );
    for (const code of requiredAdminPermissions) {
      expect(rolePermissionRepository.upsert).toHaveBeenCalledWith(
        { roleId: adminRole.id, permissionId: `permission-${code}` },
        ['roleId', 'permissionId'],
      );
    }
  });
});

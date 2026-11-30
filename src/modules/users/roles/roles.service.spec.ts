import { ForbiddenException } from '@nestjs/common';
import { SystemRoleCode } from '../../../shared/enums/role.enum.js';
import { Role } from './entities/role.entity.js';
import { RolesService } from './roles.service.js';

describe('RolesService role assignment policy', () => {
  const roleRepository = { findOne: vi.fn() };
  const rolesService = Object.assign(
    Object.create(RolesService.prototype) as RolesService,
    {
      roleRepository,
      getUserRoleCodes: vi.fn<RolesService['getUserRoleCodes']>(),
      userHasPermissions: vi.fn<RolesService['userHasPermissions']>(),
    },
  );
  const actorId = 'admin-id';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not let ADMIN assign a custom role with permissions it lacks', async () => {
    const targetRole = Object.assign(new Role(), {
      id: 'target-role',
      code: 'CUSTOM',
      level: 10,
    });
    rolesService.getUserRoleCodes.mockResolvedValue([SystemRoleCode.ADMIN]);
    roleRepository.findOne.mockResolvedValue({
      id: targetRole.id,
      rolePermissions: [{ permission: { code: 'user:delete' } }],
    });
    rolesService.userHasPermissions.mockResolvedValue(false);

    await expect(
      rolesService.assertCanAssignRole(actorId, targetRole),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(rolesService.userHasPermissions).toHaveBeenCalledWith(actorId, [
      'user:delete',
    ]);
  });

  it('allows ADMIN to assign a lower-level role within its permission set', async () => {
    const targetRole = Object.assign(new Role(), {
      id: 'target-role',
      code: 'DRIVER',
      level: 10,
    });
    rolesService.getUserRoleCodes.mockResolvedValue([SystemRoleCode.ADMIN]);
    roleRepository.findOne.mockResolvedValue({
      id: targetRole.id,
      rolePermissions: [{ permission: { code: 'report:read' } }],
    });
    rolesService.userHasPermissions.mockResolvedValue(true);

    await expect(
      rolesService.assertCanAssignRole(actorId, targetRole),
    ).resolves.toBeUndefined();
  });
});

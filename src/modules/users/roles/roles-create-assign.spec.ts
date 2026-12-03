import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { SystemRoleCode } from '../../../shared/enums/role.enum.js';
import type { CreateRoleDto } from './dto/create-role.dto.js';
import { RolesService } from './roles.service.js';

/** Création d'un rôle avec ses permissions, et rôles des administrateurs intouchables. */
describe('RolesService role creation and admin protection', () => {
  const rolesTx = { create: vi.fn((r: object) => r), save: vi.fn(async (r: object) => ({ ...r, id: 'new-role' })) };
  const rolePermissionsTx = { insert: vi.fn() };
  const roleRepository = {
    findOne: vi.fn(),
    manager: {
      transaction: vi.fn(async (work: (m: unknown) => Promise<unknown>) =>
        work({
          getRepository: (entity: { name: string }) =>
            entity.name === 'Role' ? rolesTx : rolePermissionsTx,
        }),
      ),
    },
  };
  const permissionRepository = { findBy: vi.fn() };
  const userRoleRepository = { findOneBy: vi.fn(), save: vi.fn(), create: vi.fn((r: object) => r) };
  const getUserRoleCodes = vi.fn<(id: string) => Promise<string[]>>();
  const userHasPermissions = vi.fn<(id: string, codes: string[]) => Promise<boolean>>();
  const service = Object.assign(
    Object.create(RolesService.prototype) as object,
    { roleRepository, permissionRepository, userRoleRepository, getUserRoleCodes, userHasPermissions },
  ) as unknown as RolesService;

  const dto = (level: number, permissionCodes = ['report:read']): CreateRoleDto => ({
    code: 'ROAD_AGENT',
    label: 'Agent routier',
    description: 'Suit les incidents.',
    level,
    permissionCodes,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    permissionRepository.findBy.mockImplementation(async ({ code }: { code: { _value: string[] } }) =>
      code._value.map((c) => ({ id: `p-${c}`, code: c })),
    );
    roleRepository.findOne.mockResolvedValue({
      id: 'new-role', code: 'ROAD_AGENT', label: 'Agent routier', level: 20, isSystem: false,
      description: null, rolePermissions: [{ permission: { code: 'report:read' } }],
    });
  });

  it('creates the role and its permissions in one transaction', async () => {
    getUserRoleCodes.mockResolvedValue([SystemRoleCode.SUPER_ADMIN]);
    const created = await service.createRole(dto(100), 'actor');
    expect(roleRepository.manager.transaction).toHaveBeenCalledTimes(1);
    expect(rolePermissionsTx.insert).toHaveBeenCalledWith([{ roleId: 'new-role', permissionId: 'p-report:read' }]);
    expect(created.permissions).toEqual(['report:read']);
  });

  it('rejects unknown permissions', async () => {
    getUserRoleCodes.mockResolvedValue([SystemRoleCode.SUPER_ADMIN]);
    permissionRepository.findBy.mockResolvedValue([]);
    await expect(service.createRole(dto(20, ['nope:read']), 'actor')).rejects.toBeInstanceOf(NotFoundException);
    expect(roleRepository.manager.transaction).not.toHaveBeenCalled();
  });

  it('rejects an empty permission set', async () => {
    await expect(service.createRole(dto(20, []), 'actor')).rejects.toBeInstanceOf(ConflictException);
  });

  it('keeps an ADMIN below its own level and its own permissions', async () => {
    getUserRoleCodes.mockResolvedValue([SystemRoleCode.ADMIN]);
    await expect(service.createRole(dto(80), 'actor')).rejects.toBeInstanceOf(ForbiddenException);

    userHasPermissions.mockResolvedValue(false);
    await expect(service.createRole(dto(40), 'actor')).rejects.toBeInstanceOf(ForbiddenException);

    userHasPermissions.mockResolvedValue(true);
    await expect(service.createRole(dto(40), 'actor')).resolves.toMatchObject({ code: 'ROAD_AGENT' });
  });

  it('refuses to create roles for non-admin accounts', async () => {
    getUserRoleCodes.mockResolvedValue([SystemRoleCode.AUTHORITY]);
    await expect(service.createRole(dto(20), 'actor')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it.each([SystemRoleCode.ADMIN, SystemRoleCode.SUPER_ADMIN])(
    'never changes the roles of a %s account',
    async (adminCode) => {
      getUserRoleCodes.mockImplementation(async (id) =>
        id === 'target' ? [adminCode] : [SystemRoleCode.SUPER_ADMIN],
      );
      vi.spyOn(service, 'findRoleByCode').mockResolvedValue({ id: 'r', code: 'DRIVER', level: 10 } as never);
      vi.spyOn(service, 'findRoleById').mockResolvedValue({ id: 'r', code: 'DRIVER', level: 10 } as never);
      await expect(service.assignUserRole('actor', 'target', 'DRIVER', null)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.revokeUserRole('actor', 'target', 'r')).rejects.toBeInstanceOf(ForbiddenException);
      expect(userRoleRepository.save).not.toHaveBeenCalled();
    },
  );
});

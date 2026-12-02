import { CreateUserDto } from './dto/create-user.dto.js';
import { User } from './entities/user.entity.js';
import { Role } from './roles/entities/role.entity.js';
import { RolesService } from './roles/roles.service.js';
import type { UsersRepositoryPort } from './users.repository.js';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  let usersService: UsersService;
  const repository = {
    findPage: vi.fn<UsersRepositoryPort['findPage']>(),
    findById: vi.fn<UsersRepositoryPort['findById']>(),
    findByEmail: vi.fn<UsersRepositoryPort['findByEmail']>(),
    create: vi.fn<UsersRepositoryPort['create']>(),
    update: vi.fn<UsersRepositoryPort['update']>(),
    delete: vi.fn<UsersRepositoryPort['delete']>(),
    setPasswordResetToken: vi.fn<
      UsersRepositoryPort['setPasswordResetToken']
    >(),
    clearPasswordResetToken: vi.fn<
      UsersRepositoryPort['clearPasswordResetToken']
    >(),
    consumePasswordResetToken: vi.fn<
      UsersRepositoryPort['consumePasswordResetToken']
    >(),
  };
  const role = Object.assign(new Role(), {
    id: 'role-id',
    code: 'DRIVER',
    label: 'Driver',
    level: 10,
  });
  const rolesService = Object.assign(
    Object.create(RolesService.prototype) as RolesService,
    {
      findRoleByCode: vi.fn<RolesService['findRoleByCode']>(),
      assertCanAssignRole: vi.fn<RolesService['assertCanAssignRole']>(),
    },
  );
  const actor = {
    id: 'admin-id',
    email: 'admin@example.com',
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    rolesService.findRoleByCode.mockResolvedValue(role);
    rolesService.assertCanAssignRole.mockResolvedValue(undefined);
    usersService = new UsersService(repository, rolesService);
  });

  it('normalizes email, hashes the password, and returns no credential fields', async () => {
    repository.findByEmail.mockResolvedValue(null);
    repository.create.mockImplementation(
      async (data: Partial<User>, assignedRole: Role) =>
        Object.assign(new User(), {
          ...data,
          id: 'a0f86b3f-d6a8-4fe9-9f31-cf590f22c7de',
          userRoles: [{ role: assignedRole }],
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        }),
    );

    const user = await usersService.create(
      {
        name: ' Amina Mballa ',
        email: ' AMINA@Example.com ',
        password: 'StrongPass123!',
        roleCode: 'DRIVER',
      } satisfies CreateUserDto,
      actor,
    );

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Amina Mballa',
        email: 'amina@example.com',
        status: 'PENDING',
        mustChangePassword: true,
      }),
      role,
      actor.id,
    );
    expect(rolesService.assertCanAssignRole).toHaveBeenCalledWith(
      actor.id,
      role,
    );
    const storedUser = repository.create.mock.calls[0]?.[0];
    expect(storedUser.passwordHash).not.toBe('StrongPass123!');
    expect(storedUser.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(user).not.toHaveProperty('passwordHash');
    expect(user.email).toBe('amina@example.com');
  });

  it('rejects duplicate email addresses before creating a user', async () => {
    repository.findByEmail.mockResolvedValue(
      Object.assign(new User(), { id: 'existing-user' }),
    );

    await expect(
      usersService.create({
        name: 'Amina Mballa',
        email: 'AMINA@example.com',
        password: 'StrongPass123!',
        roleCode: 'DRIVER',
      },
      actor,
    ),
    ).rejects.toMatchObject({ status: 409 });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('physically deletes a user instead of retaining it for email uniqueness', async () => {
    const user = Object.assign(new User(), { id: 'user-id' });
    repository.findById.mockResolvedValue(user);
    repository.delete.mockResolvedValue(true);

    await usersService.remove(user.id);

    expect(repository.delete).toHaveBeenCalledWith(user.id);
  });
});

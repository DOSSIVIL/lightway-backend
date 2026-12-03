import ExcelJS from 'exceljs';
import { CreateUserDto } from './dto/create-user.dto.js';
import { User } from './entities/user.entity.js';
import { Role } from './roles/entities/role.entity.js';
import { RolesService } from './roles/roles.service.js';
import { RegistrationPeriod } from '../../shared/enums/registration-period.enum.js';
import type { UsersRepositoryPort } from './users.repository.js';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  let usersService: UsersService;
  const repository = {
    findPage: vi.fn<UsersRepositoryPort['findPage']>(),
    findRegistrationStats: vi.fn<
      UsersRepositoryPort['findRegistrationStats']
    >(),
    findRegistrationUsers: vi.fn<
      UsersRepositoryPort['findRegistrationUsers']
    >(),
    findById: vi.fn<UsersRepositoryPort['findById']>(),
    findByEmail: vi.fn<UsersRepositoryPort['findByEmail']>(),
    create: vi.fn<UsersRepositoryPort['create']>(),
    update: vi.fn<UsersRepositoryPort['update']>(),
    delete: vi.fn<UsersRepositoryPort['delete']>(),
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

  it('returns registration counts for the selected period', async () => {
    const data = [{ period: '2026-12-01', count: 3 }];
    repository.findRegistrationStats.mockResolvedValue(data);

    await expect(
      usersService.getRegistrationStats(RegistrationPeriod.WEEK),
    ).resolves.toEqual({
      period: RegistrationPeriod.WEEK,
      data,
    });
    expect(repository.findRegistrationStats).toHaveBeenCalledWith(
      RegistrationPeriod.WEEK,
    );
  });

  it('exports selected-period user details and registration counts to Excel', async () => {
    repository.findRegistrationStats.mockResolvedValue([
      { period: '2026-12-01', count: 1 },
    ]);
    repository.findRegistrationUsers.mockResolvedValue([
      Object.assign(new User(), {
        id: 'user-id',
        name: 'Amina Mballa',
        email: 'amina@example.com',
        status: 'ACTIVE',
        createdAt: new Date('2026-12-01T10:00:00.000Z'),
        updatedAt: new Date('2026-12-02T10:00:00.000Z'),
        firstLoginAt: null,
        lastLoginAt: null,
        loginCount: 0,
        mustChangePassword: false,
        userRoles: [{ role: { label: 'Administrateur' }, expiresAt: null }],
      }),
    ]);

    const file = await usersService.exportRegistrationWorkbook(
      RegistrationPeriod.MONTH,
    );
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(file);

    expect(workbook.worksheets.map(({ name }) => name)).toEqual([
      'Évolution',
      'Utilisateurs',
    ]);
    expect(workbook.getWorksheet('Évolution')?.getRow(2).getCell(2).value).toBe(
      1,
    );
    expect(
      workbook.getWorksheet('Utilisateurs')?.getRow(2).getCell(3).value,
    ).toBe('amina@example.com');
    const userHeaders = workbook
      .getWorksheet('Utilisateurs')
      ?.getRow(1)
      .values?.map(String);
    expect(userHeaders).toContain('Adresse e-mail');
    expect(userHeaders).not.toContain('passwordHash');
    expect(userHeaders).not.toContain('resetPasswordTokenHash');
    expect(repository.findRegistrationUsers).toHaveBeenCalledWith(
      RegistrationPeriod.MONTH,
    );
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

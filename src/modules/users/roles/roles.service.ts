import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, QueryFailedError, Repository } from 'typeorm';
import { SystemRoleCode } from '../../../shared/enums/role.enum.js';
import { UserRole } from '../roles/entities/user-role.entity.js';
import { CreateRoleDto } from './dto/create-role.dto.js';
import { PermissionResponseDto } from './dto/permission-response.dto.js';
import { RoleResponseDto } from './dto/role-response.dto.js';
import { UpdateRoleDto } from './dto/update-role.dto.js';
import { Permission } from './entities/permission.entity.js';
import { RolePermission } from './entities/role-permission.entity.js';
import { Role } from './entities/role.entity.js';

const SYSTEM_ROLES = [
  {
    code: SystemRoleCode.SUPER_ADMIN,
    label: 'Super Administrateur',
    level: 100,
    description: 'Accès total et gestion du système.',
  },
  {
    code: SystemRoleCode.ADMIN,
    label: 'Administrateur',
    level: 80,
    description: 'Gestion du back-office.',
  },
  {
    code: SystemRoleCode.AUTHORITY,
    label: 'Autorité (Gendarmerie / Police)',
    level: 60,
    description: 'Validation officielle et signalement des contrôles.',
  },
  {
    code: SystemRoleCode.MUNICIPALITY,
    label: 'Mairie / Communauté Urbaine',
    level: 50,
    description: 'Signalement des problèmes de voirie urbaine.',
  },
  {
    code: SystemRoleCode.MINTP,
    label: 'MINTP - Travaux Publics',
    level: 50,
    description: 'Signalement sur les grands axes et ouvrages.',
  },
  {
    code: SystemRoleCode.PARTNER,
    label: 'Partenaire Officiel',
    level: 30,
    description: 'Accès API uniquement, sans accès à l’interface.',
  },
  {
    code: SystemRoleCode.DRIVER,
    label: 'Conducteur',
    level: 10,
    description: 'Accès depuis l’application mobile.',
  },
] as const;

const PERMISSION_CODES = [
  'user:create',
  'user:read',
  'user:update',
  'user:delete',
  'user:assign_role',
  'auth:login',
  'auth:logout',
  'auth:refresh',
  'auth:mfa',
  'session:revoke',
  'role:create',
  'role:read',
  'role:update',
  'role:delete',
  'permission:read',
  'permission:assign',
  'danger_point:create',
  'danger_point:read',
  'danger_point:update',
  'danger_point:delete',
  'danger_point:validate',
  'map:read',
  'map:update',
  'report:create',
  'report:read',
  'report:confirm',
  'report:invalidate',
  'report:moderate',
  'partner:read',
  'partner:update',
  'api:consume',
  'audit:read',
  'stats:read',
  'stats:export',
] as const;

const AUTH_PERMISSIONS = [
  'auth:login',
  'auth:logout',
  'auth:refresh',
  'auth:mfa',
] as const;

const ROLE_DEFAULT_PERMISSIONS: Record<SystemRoleCode, readonly string[]> = {
  [SystemRoleCode.SUPER_ADMIN]: PERMISSION_CODES,
  [SystemRoleCode.ADMIN]: PERMISSION_CODES.filter(
    (code) =>
      code !== 'user:delete' &&
      !code.startsWith('role:') &&
      !code.startsWith('permission:'),
  ).concat('role:create', 'role:read', 'permission:read'),
  [SystemRoleCode.AUTHORITY]: [
    ...AUTH_PERMISSIONS,
    'danger_point:create',
    'danger_point:read',
    'danger_point:validate',
    'report:read',
    'report:confirm',
    'report:invalidate',
    'stats:read',
  ],
  [SystemRoleCode.MUNICIPALITY]: [
    ...AUTH_PERMISSIONS,
    'danger_point:create',
    'danger_point:read',
    'danger_point:validate',
    'report:create',
    'report:read',
    'report:confirm',
    'stats:read',
  ],
  [SystemRoleCode.MINTP]: [
    ...AUTH_PERMISSIONS,
    'danger_point:create',
    'danger_point:read',
    'danger_point:validate',
    'report:create',
    'report:read',
    'report:confirm',
    'stats:read',
  ],
  [SystemRoleCode.PARTNER]: ['api:consume', 'stats:read'],
  [SystemRoleCode.DRIVER]: [
    ...AUTH_PERMISSIONS,
    'danger_point:create',
    'danger_point:read',
    'report:create',
    'report:confirm',
  ],
};

@Injectable()
export class RolesService implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    @InjectRepository(Permission)
    private readonly permissionRepository: Repository<Permission>,
    @InjectRepository(RolePermission)
    private readonly rolePermissionRepository: Repository<RolePermission>,
    @InjectRepository(UserRole)
    private readonly userRoleRepository: Repository<UserRole>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.ensureSystemRolesAndPermissions();
  }

  async ensureSystemRolesAndPermissions(): Promise<void> {
    for (const role of SYSTEM_ROLES) {
      await this.roleRepository.upsert(
        { ...role, isSystem: true },
        ['code'],
      );
    }

    for (const code of PERMISSION_CODES) {
      const [resource, action] = code.split(':');
      await this.permissionRepository.upsert(
        { code, resource, action, description: `${action} ${resource}` },
        ['code'],
      );
    }

    const roles = await this.roleRepository.find({
      where: SYSTEM_ROLES.map(({ code }) => ({ code })),
    });
    const permissions = await this.permissionRepository.find();
    const rolesByCode = new Map(roles.map((role) => [role.code, role]));
    const permissionsByCode = new Map(
      permissions.map((permission) => [permission.code, permission]),
    );

    for (const [roleCode, permissionCodes] of Object.entries(
      ROLE_DEFAULT_PERMISSIONS,
    )) {
      const role = rolesByCode.get(roleCode);
      if (!role) {
        throw new Error(`System role ${roleCode} could not be seeded`);
      }

      if (
        (await this.rolePermissionRepository.count({
          where: { roleId: role.id },
        })) > 0
      ) {
        continue;
      }

      for (const permissionCode of permissionCodes) {
        const permission = permissionsByCode.get(permissionCode);
        if (!permission) {
          throw new Error(`Permission ${permissionCode} could not be seeded`);
        }
        await this.rolePermissionRepository.upsert(
          { roleId: role.id, permissionId: permission.id },
          ['roleId', 'permissionId'],
        );
      }
    }

    const adminRole = rolesByCode.get(SystemRoleCode.ADMIN);
    if (!adminRole) {
      throw new Error('System role ADMIN could not be seeded');
    }
    const adminManagementPermissions = [
      'role:create',
      'role:read',
      'permission:read',
      'user:read',
      'user:assign_role',
    ];
    for (const code of adminManagementPermissions) {
      const permission = permissionsByCode.get(code);
      if (!permission) {
        throw new Error(`Permission ${code} could not be seeded`);
      }
      await this.rolePermissionRepository.upsert(
        { roleId: adminRole.id, permissionId: permission.id },
        ['roleId', 'permissionId'],
      );
    }
  }

  async findAllRoles(): Promise<RoleResponseDto[]> {
    const roles = await this.roleRepository
      .createQueryBuilder('role')
      .leftJoinAndSelect('role.rolePermissions', 'rolePermission')
      .leftJoinAndSelect('rolePermission.permission', 'permission')
      .orderBy('role.level', 'DESC')
      .addOrderBy('role.code', 'ASC')
      .getMany();

    return roles.map((role) => this.toRoleResponse(role));
  }

  async findRoleById(id: string): Promise<Role> {
    const role = await this.roleRepository.findOne({
      where: { id },
      relations: { rolePermissions: { permission: true } },
    });
    if (!role) {
      throw new NotFoundException(`Role ${id} was not found`);
    }
    return role;
  }

  async findRoleByCode(code: string): Promise<Role> {
    const role = await this.roleRepository.findOneBy({ code });
    if (!role) {
      throw new NotFoundException(`Role ${code} was not found`);
    }
    return role;
  }

  /**
   * Crée un rôle personnalisé avec son poids et ses permissions (une seule
   * transaction : jamais de rôle sans droit). Hors SUPER_ADMIN : créateur
   * ADMIN, poids < 80, et seulement des permissions qu'il possède lui-même.
   */
  async createRole(dto: CreateRoleDto, actorId: string): Promise<RoleResponseDto> {
    const codes = [...new Set(dto.permissionCodes)];
    if (codes.length === 0) {
      throw new ConflictException('A role must have at least one permission');
    }
    const permissions = await this.permissionRepository.findBy({
      code: In(codes),
    });
    if (permissions.length !== codes.length) {
      throw new NotFoundException('One or more permissions were not found');
    }

    const actorRoleCodes = await this.getUserRoleCodes(actorId);
    if (!actorRoleCodes.includes(SystemRoleCode.SUPER_ADMIN)) {
      if (!actorRoleCodes.includes(SystemRoleCode.ADMIN) || dto.level >= 80) {
        throw new ForbiddenException(
          'You cannot create a role at or above your access level',
        );
      }
      if (!(await this.userHasPermissions(actorId, codes))) {
        throw new ForbiddenException(
          'You cannot create a role with permissions you do not have',
        );
      }
    }

    try {
      const roleId = await this.roleRepository.manager.transaction(async (manager) => {
        const roles = manager.getRepository(Role);
        const role = await roles.save(
          roles.create({
            code: dto.code,
            label: dto.label,
            description: dto.description,
            level: dto.level,
            isSystem: false,
          }),
        );
        await manager.getRepository(RolePermission).insert(
          permissions.map(({ id }) => ({ roleId: role.id, permissionId: id })),
        );
        return role.id;
      });
      return this.toRoleResponse(await this.findRoleById(roleId));
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException(`Role ${dto.code} already exists`);
      }
      throw error;
    }
  }

  async updateRole(id: string, dto: UpdateRoleDto): Promise<RoleResponseDto> {
    const role = await this.findRoleById(id);
    if (role.isSystem) {
      throw new ForbiddenException('System roles cannot be modified');
    }

    Object.assign(role, dto);
    return this.toRoleResponse(await this.roleRepository.save(role));
  }

  async deleteRole(id: string): Promise<void> {
    const role = await this.findRoleById(id);
    if (role.isSystem) {
      throw new ForbiddenException('System roles cannot be deleted');
    }

    if ((await this.userRoleRepository.count({ where: { roleId: id } })) > 0) {
      throw new ConflictException('A role assigned to users cannot be deleted');
    }

    await this.roleRepository.remove(role);
  }

  async findAllPermissions(): Promise<PermissionResponseDto[]> {
    const permissions = await this.permissionRepository.find({
      order: { resource: 'ASC', action: 'ASC' },
    });
    return permissions.map((permission) => this.toPermissionResponse(permission));
  }

  async assignPermissions(
    roleId: string,
    permissionCodes: string[],
  ): Promise<RoleResponseDto> {
    const role = await this.findRoleById(roleId);
    this.assertPermissionsEditable(role);
    const permissions = await this.permissionRepository.findBy(
      permissionCodes.map((code) => ({ code })),
    );
    if (permissions.length !== new Set(permissionCodes).size) {
      throw new NotFoundException('One or more permissions were not found');
    }

    for (const permission of permissions) {
      await this.rolePermissionRepository.upsert(
        { roleId, permissionId: permission.id },
        ['roleId', 'permissionId'],
      );
    }

    return this.toRoleResponse(await this.findRoleById(role.id));
  }

  /**
   * Replaces the whole permission set of a role in one transaction (the admin
   * permission matrix saves the checked boxes). SUPER_ADMIN is locked, and a
   * role keeps at least one permission (an empty system role would be
   * re-seeded with its defaults on the next start).
   */
  async replacePermissions(
    roleId: string,
    permissionCodes: string[],
  ): Promise<RoleResponseDto> {
    const role = await this.findRoleById(roleId);
    this.assertPermissionsEditable(role);
    const codes = [...new Set(permissionCodes)];
    if (codes.length === 0) {
      throw new ConflictException('A role must keep at least one permission');
    }
    const permissions = await this.permissionRepository.findBy({
      code: In(codes),
    });
    if (permissions.length !== codes.length) {
      throw new NotFoundException('One or more permissions were not found');
    }
    const permissionIds = permissions.map(({ id }) => id);

    await this.rolePermissionRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(RolePermission);
      await repository.delete({ roleId, permissionId: Not(In(permissionIds)) });
      await repository.upsert(
        permissionIds.map((permissionId) => ({ roleId, permissionId })),
        ['roleId', 'permissionId'],
      );
    });

    return this.toRoleResponse(await this.findRoleById(roleId));
  }

  private assertPermissionsEditable(role: Role): void {
    if (role.code === SystemRoleCode.SUPER_ADMIN) {
      throw new ForbiddenException(
        'SUPER_ADMIN permissions cannot be modified',
      );
    }
  }

  async revokePermission(roleId: string, permissionId: string): Promise<void> {
    const role = await this.findRoleById(roleId);
    this.assertPermissionsEditable(role);
    if ((role.rolePermissions?.length ?? 0) <= 1) {
      throw new ConflictException('A role must keep at least one permission');
    }
    const permission = await this.permissionRepository.findOneBy({
      id: permissionId,
    });
    if (!permission) {
      throw new NotFoundException(`Permission ${permissionId} was not found`);
    }

    const result = await this.rolePermissionRepository.delete({
      roleId: role.id,
      permissionId,
    });
    if (result.affected !== 1) {
      throw new NotFoundException('This permission is not assigned to the role');
    }
  }

  async assignUserRole(
    actorId: string,
    userId: string,
    roleCode: string,
    expiresAt: Date | null,
  ): Promise<void> {
    if (expiresAt && expiresAt <= new Date()) {
      throw new ConflictException('Role expiry must be in the future');
    }
    const role = await this.findRoleByCode(roleCode);
    await this.assertTargetNotAdministrator(userId);
    await this.assertCanAssignRole(actorId, role);

    const existing = await this.userRoleRepository.findOneBy({
      userId,
      roleId: role.id,
    });
    if (existing) {
      if (!existing.expiresAt || existing.expiresAt > new Date()) {
        throw new ConflictException('The user already has this role');
      }
      existing.assignedBy = actorId;
      existing.assignedAt = new Date();
      existing.expiresAt = expiresAt;
      await this.userRoleRepository.save(existing);
      return;
    }

    await this.userRoleRepository.save(
      this.userRoleRepository.create({
        userId,
        roleId: role.id,
        assignedBy: actorId,
        expiresAt,
      }),
    );
  }

  async revokeUserRole(
    actorId: string,
    userId: string,
    roleId: string,
  ): Promise<void> {
    const role = await this.findRoleById(roleId);
    await this.assertTargetNotAdministrator(userId);
    const actorRoles = await this.getUserRoleCodes(actorId);
    if (!actorRoles.includes(SystemRoleCode.SUPER_ADMIN)) {
      if (!actorRoles.includes(SystemRoleCode.ADMIN) || role.level >= 80) {
        throw new ForbiddenException(
          'You cannot revoke a role at or above your access level',
        );
      }
    }

    const assignment = await this.userRoleRepository.findOneBy({
      userId,
      roleId,
    });
    if (!assignment) {
      throw new NotFoundException('This role is not assigned to the user');
    }

    const now = new Date();
    if (!assignment.expiresAt || assignment.expiresAt > now) {
      const activeRoleCount = await this.userRoleRepository
        .createQueryBuilder('userRole')
        .where('userRole.userId = :userId', { userId })
        .andWhere(
          '(userRole.expiresAt IS NULL OR userRole.expiresAt > :now)',
          { now },
        )
        .getCount();
      if (activeRoleCount <= 1) {
        throw new ConflictException('A user must retain at least one role');
      }
    }

    const result = await this.userRoleRepository.delete({ userId, roleId });
    if (result.affected !== 1) {
      throw new NotFoundException('This role is not assigned to the user');
    }
  }

  async getUserRoleCodes(userId: string): Promise<string[]> {
    const roles = await this.userRoleRepository
      .createQueryBuilder('userRole')
      .innerJoin('userRole.role', 'role')
      .where('userRole.userId = :userId', { userId })
      .andWhere(
        '(userRole.expiresAt IS NULL OR userRole.expiresAt > :now)',
        { now: new Date() },
      )
      .select('role.code', 'code')
      .getRawMany<{ code: string }>();

    return roles.map(({ code }) => code);
  }

  /** Distinct permission codes granted by the user's active roles. */
  async getUserPermissionCodes(userId: string): Promise<string[]> {
    const grants = await this.userRoleRepository
      .createQueryBuilder('userRole')
      .innerJoin('userRole.role', 'role')
      .innerJoin('role.rolePermissions', 'rolePermission')
      .innerJoin('rolePermission.permission', 'permission')
      .where('userRole.userId = :userId', { userId })
      .andWhere(
        '(userRole.expiresAt IS NULL OR userRole.expiresAt > :now)',
        { now: new Date() },
      )
      .select('DISTINCT permission.code', 'code')
      .getRawMany<{ code: string }>();

    return grants.map(({ code }) => code).sort();
  }

  async userHasPermissions(
    userId: string,
    requiredPermissions: string[],
  ): Promise<boolean> {
    if (requiredPermissions.length === 0) {
      return true;
    }
    const grants = await this.userRoleRepository
      .createQueryBuilder('userRole')
      .innerJoin('userRole.role', 'role')
      .innerJoin('role.rolePermissions', 'rolePermission')
      .innerJoin('rolePermission.permission', 'permission')
      .where('userRole.userId = :userId', { userId })
      .andWhere(
        '(userRole.expiresAt IS NULL OR userRole.expiresAt > :now)',
        { now: new Date() },
      )
      .andWhere('permission.code IN (:...requiredPermissions)', {
        requiredPermissions,
      })
      .select('DISTINCT permission.code', 'code')
      .getRawMany<{ code: string }>();

    return new Set(grants.map(({ code }) => code)).size ===
      new Set(requiredPermissions).size;
  }

  /** Les rôles d'un administrateur (ADMIN ou SUPER_ADMIN) ne se modifient pas. */
  async assertTargetNotAdministrator(userId: string): Promise<void> {
    const codes = await this.getUserRoleCodes(userId);
    if (
      codes.includes(SystemRoleCode.SUPER_ADMIN) ||
      codes.includes(SystemRoleCode.ADMIN)
    ) {
      throw new ForbiddenException(
        'The roles of an administrator account cannot be changed',
      );
    }
  }

  async assertCanAssignRole(actorId: string, targetRole: Role): Promise<void> {
    const actorRoleCodes = await this.getUserRoleCodes(actorId);
    if (actorRoleCodes.includes(SystemRoleCode.SUPER_ADMIN)) {
      return;
    }
    if (
      !actorRoleCodes.includes(SystemRoleCode.ADMIN) ||
      targetRole.level >= 80
    ) {
      throw new ForbiddenException(
        'You cannot assign a role at or above your access level',
      );
    }

    const roleWithPermissions = await this.roleRepository.findOne({
      where: { id: targetRole.id },
      relations: { rolePermissions: { permission: true } },
    });
    if (!roleWithPermissions) {
      throw new NotFoundException(`Role ${targetRole.id} was not found`);
    }

    const targetPermissions =
      roleWithPermissions.rolePermissions?.map(
        ({ permission }) => permission.code,
      ) ?? [];
    if (!(await this.userHasPermissions(actorId, targetPermissions))) {
      throw new ForbiddenException(
        'You cannot assign a role with permissions you do not have',
      );
    }
  }

  private toRoleResponse(role: Role): RoleResponseDto {
    return {
      id: role.id,
      code: role.code,
      label: role.label,
      level: role.level,
      isSystem: role.isSystem,
      description: role.description,
      permissions:
        role.rolePermissions?.map(
          (rolePermission) => rolePermission.permission.code,
        ) ?? [],
    };
  }

  private toPermissionResponse(
    permission: Permission,
  ): PermissionResponseDto {
    return {
      id: permission.id,
      code: permission.code,
      resource: permission.resource,
      action: permission.action,
      description: permission.description,
    };
  }

  private isUniqueViolation(error: unknown): boolean {
    return (
      error instanceof QueryFailedError &&
      typeof error.driverError === 'object' &&
      error.driverError !== null &&
      'code' in error.driverError &&
      error.driverError.code === '23505'
    );
  }
}

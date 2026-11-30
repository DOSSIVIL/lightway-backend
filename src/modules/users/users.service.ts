import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { CreateUserDto } from './dto/create-user.dto.js';
import { ListUsersQueryDto } from './dto/list-users-query.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UserResponseDto } from './dto/user-response.dto.js';
import { User } from './entities/user.entity.js';
import { UserStatus } from '../../shared/enums/user-status.enum.js';
import { RolesService } from './roles/roles.service.js';
import type { AuthenticatedUser } from './auth/interfaces/authenticated-user.interface.js';
import {
  UsersRepository,
  type UsersRepositoryPort,
} from './users.repository.js';

@Injectable()
export class UsersService {
  private readonly bcryptRounds = 12;

  constructor(
    @Inject(UsersRepository)
    private readonly usersRepository: UsersRepositoryPort,
    private readonly rolesService: RolesService,
  ) {}

  async findAll(query: ListUsersQueryDto) {
    const { users, total } = await this.usersRepository.findPage(query);

    return {
      data: users.map((user) => this.toResponse(user)),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async findOne(id: string): Promise<UserResponseDto> {
    const user = await this.requireUser(id);
    return this.toResponse(user);
  }

  async create(
    dto: CreateUserDto,
    actor: AuthenticatedUser,
  ): Promise<UserResponseDto> {
    const email = this.normalizeEmail(dto.email);
    if (await this.usersRepository.findByEmail(email)) {
      throw new ConflictException('A user with this email already exists');
    }
    const role = await this.rolesService.findRoleByCode(dto.roleCode);
    await this.rolesService.assertCanAssignRole(actor.id, role);

    const user: Partial<User> = {
      name: dto.name.trim(),
      email,
      passwordHash: await this.hashPassword(dto.password),
      status: UserStatus.PENDING,
      mustChangePassword: true,
    };

    try {
      return this.toResponse(
        await this.usersRepository.create(user, role, actor.id),
      );
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException('A user with this email already exists');
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateUserDto): Promise<UserResponseDto> {
    const existing = await this.requireUser(id);
    const changes: Partial<User> = {};

    if (dto.name !== undefined) {
      changes.name = dto.name.trim();
    }

    if (dto.email !== undefined) {
      const email = this.normalizeEmail(dto.email);
      const duplicate = await this.usersRepository.findByEmail(email);
      if (duplicate && duplicate.id !== id) {
        throw new ConflictException('A user with this email already exists');
      }
      changes.email = email;
    }

    if (dto.password !== undefined) {
      changes.passwordHash = await this.hashPassword(dto.password);
      changes.mustChangePassword = true;
    }

    if (Object.keys(changes).length === 0) {
      return this.toResponse(existing);
    }

    try {
      const updated = await this.usersRepository.update(id, changes);
      if (!updated) {
        throw new NotFoundException(`User ${id} was not found`);
      }
      return this.toResponse(updated);
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException('A user with this email already exists');
      }
      throw error;
    }
  }

  async remove(id: string): Promise<void> {
    await this.requireUser(id);
    const deleted = await this.usersRepository.delete(id);
    if (!deleted) {
      throw new NotFoundException(`User ${id} was not found`);
    }
  }

  async assignRole(
    actorId: string,
    userId: string,
    roleCode: string,
    expiresAt: Date | null,
  ): Promise<UserResponseDto> {
    await this.requireUser(userId);
    await this.rolesService.assignUserRole(
      actorId,
      userId,
      roleCode,
      expiresAt,
    );
    return this.findOne(userId);
  }

  async revokeRole(
    actorId: string,
    userId: string,
    roleId: string,
  ): Promise<UserResponseDto> {
    await this.requireUser(userId);
    await this.rolesService.revokeUserRole(actorId, userId, roleId);
    return this.findOne(userId);
  }

  async setStatus(id: string, status: UserStatus): Promise<UserResponseDto> {
    await this.requireUser(id);
    if (status !== UserStatus.ACTIVE && status !== UserStatus.SUSPENDED) {
      throw new BadRequestException('Only ACTIVE or SUSPENDED can be set');
    }
    const updated = await this.usersRepository.update(id, { status });
    if (!updated) {
      throw new NotFoundException(`User ${id} was not found`);
    }
    return this.toResponse(updated);
  }

  async connectionStatus(id: string) {
    const user = await this.requireUser(id);
    const label =
      user.status === UserStatus.SUSPENDED
        ? 'SUSPENDED'
        : !user.firstLoginAt
          ? 'NEVER_CONNECTED'
          : user.mustChangePassword
            ? 'PENDING_PASSWORD_CHANGE'
            : 'ACTIVE';

    return {
      status: label,
      firstLoginAt: user.firstLoginAt,
      lastLoginAt: user.lastLoginAt,
      loginCount: user.loginCount,
      mustChangePassword: user.mustChangePassword,
    };
  }

  async requireUser(id: string): Promise<User> {
    const user = await this.usersRepository.findById(id);
    if (!user) {
      throw new NotFoundException(`User ${id} was not found`);
    }
    return user;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.usersRepository.findByEmail(this.normalizeEmail(email));
  }

  async savePasswordResetToken(
    id: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await this.usersRepository.setPasswordResetToken(id, tokenHash, expiresAt);
  }

  async clearPasswordResetToken(id: string, tokenHash: string): Promise<void> {
    await this.usersRepository.clearPasswordResetToken(id, tokenHash);
  }

  async resetPassword(tokenHash: string, password: string): Promise<void> {
    const passwordHash = await this.hashPassword(password);
    const consumed = await this.usersRepository.consumePasswordResetToken(
      tokenHash,
      passwordHash,
      new Date(),
    );
    if (!consumed) {
      throw new BadRequestException(
        'The password reset link is invalid or expired',
      );
    }
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private async hashPassword(password: string): Promise<string> {
    if (Buffer.byteLength(password, 'utf8') > 72) {
      throw new BadRequestException('Password must not exceed 72 UTF-8 bytes');
    }
    return bcrypt.hash(password, this.bcryptRounds);
  }

  private toResponse(user: User): UserResponseDto {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      roles:
        user.userRoles
          ?.filter(({ expiresAt }) => !expiresAt || expiresAt > new Date())
          .map(({ role, expiresAt }) => ({
            code: role.code,
            label: role.label,
            level: role.level,
            expiresAt,
          })) ?? [],
      status: user.status,
      mustChangePassword: user.mustChangePassword,
      firstLoginAt: user.firstLoginAt,
      lastLoginAt: user.lastLoginAt,
      loginCount: user.loginCount,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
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

import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, MoreThan, Repository } from 'typeorm';
import { UserStatus } from '../../shared/enums/user-status.enum.js';
import { User } from './entities/user.entity.js';
import { Role } from './roles/entities/role.entity.js';
import { UserRole } from './roles/entities/user-role.entity.js';

export interface UserListFilters {
  page: number;
  limit: number;
  search?: string;
  role?: string;
  status?: UserStatus;
  connected?: boolean;
}

export interface UsersRepositoryPort {
  findPage(filters: UserListFilters): Promise<{ users: User[]; total: number }>;
  findById(id: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  create(user: Partial<User>, role: Role, assignedBy: string): Promise<User>;
  update(id: string, changes: Partial<User>): Promise<User | null>;
  delete(id: string): Promise<boolean>;
  setPasswordResetToken(
    id: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void>;
  clearPasswordResetToken(id: string, tokenHash: string): Promise<void>;
  consumePasswordResetToken(
    tokenHash: string,
    passwordHash: string,
    now: Date,
  ): Promise<boolean>;
}

@Injectable()
export class UsersRepository implements UsersRepositoryPort {
  constructor(
    @InjectRepository(User)
    private readonly repository: Repository<User>,
    private readonly dataSource: DataSource,
  ) {}

  async findPage(
    filters: UserListFilters,
  ): Promise<{ users: User[]; total: number }> {
    const query = this.repository.createQueryBuilder('user');
    query
      .leftJoinAndSelect('user.userRoles', 'userRole')
      .leftJoinAndSelect('userRole.role', 'role');

    if (filters.search?.trim()) {
      query.andWhere('(user.name ILIKE :search OR user.email ILIKE :search)', {
        search: `%${filters.search.trim()}%`,
      });
    }

    if (filters.role) {
      query
        .andWhere('role.code = :role', { role: filters.role })
        .andWhere(
          '(userRole.expiresAt IS NULL OR userRole.expiresAt > :now)',
          { now: new Date() },
        );
    }

    if (filters.status) {
      query.andWhere('user.status = :status', { status: filters.status });
    }

    if (filters.connected === true) {
      query.andWhere('user.firstLoginAt IS NOT NULL');
    } else if (filters.connected === false) {
      query.andWhere('user.firstLoginAt IS NULL');
    }

    const [users, total] = await query
      .orderBy('user.createdAt', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();

    return { users, total };
  }

  findById(id: string): Promise<User | null> {
    return this.repository.findOne({
      where: { id },
      relations: { userRoles: { role: true } },
    });
  }

  findByEmail(email: string): Promise<User | null> {
    return this.repository.findOneBy({ email });
  }

  create(user: Partial<User>, role: Role, assignedBy: string): Promise<User> {
    return this.dataSource.transaction(async (manager) => {
      const users = manager.getRepository(User);
      const userRoles = manager.getRepository(UserRole);
      const created = await users.save(users.create(user));
      await userRoles.save(
        userRoles.create({
          userId: created.id,
          roleId: role.id,
          assignedBy,
        }),
      );
      const persisted = await users.findOne({
        where: { id: created.id },
        relations: { userRoles: { role: true } },
      });
      if (!persisted) {
        throw new Error('Created user could not be loaded');
      }
      return persisted;
    });
  }

  async update(id: string, changes: Partial<User>): Promise<User | null> {
    await this.repository.update(id, changes);
    return this.findById(id);
  }

  async delete(id: string): Promise<boolean> {
    await this.repository.update(id, { status: UserStatus.DELETED });
    const result = await this.repository.softDelete(id);
    return result.affected === 1;
  }

  async setPasswordResetToken(
    id: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await this.repository.update(id, {
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpiresAt: expiresAt,
    });
  }

  async clearPasswordResetToken(id: string, tokenHash: string): Promise<void> {
    await this.repository.update(
      { id, resetPasswordTokenHash: tokenHash },
      { resetPasswordTokenHash: null, resetPasswordExpiresAt: null },
    );
  }

  async consumePasswordResetToken(
    tokenHash: string,
    passwordHash: string,
    now: Date,
  ): Promise<boolean> {
    const result = await this.repository.update(
      {
        resetPasswordTokenHash: tokenHash,
        resetPasswordExpiresAt: MoreThan(now),
      },
      {
        passwordHash,
        mustChangePassword: false,
        resetPasswordTokenHash: null,
        resetPasswordExpiresAt: null,
      },
    );

    return result.affected === 1;
  }
}

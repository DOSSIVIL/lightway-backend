import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { RegistrationPeriod } from '../../shared/enums/registration-period.enum.js';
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

export interface RegistrationStatsPoint {
  period: string;
  count: number;
}

const REGISTRATION_BUCKETS: Record<
  RegistrationPeriod,
  { lookback: string; step: string; unit: RegistrationPeriod }
> = {
  [RegistrationPeriod.DAY]: {
    lookback: '13 days',
    step: '1 day',
    unit: RegistrationPeriod.DAY,
  },
  [RegistrationPeriod.WEEK]: {
    lookback: '11 weeks',
    step: '1 week',
    unit: RegistrationPeriod.WEEK,
  },
  [RegistrationPeriod.MONTH]: {
    lookback: '11 months',
    step: '1 month',
    unit: RegistrationPeriod.MONTH,
  },
};

export interface UsersRepositoryPort {
  findPage(filters: UserListFilters): Promise<{ users: User[]; total: number }>;
  findRegistrationStats(
    period: RegistrationPeriod,
  ): Promise<RegistrationStatsPoint[]>;
  findRegistrationUsers(period: RegistrationPeriod): Promise<User[]>;
  findById(id: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  create(user: Partial<User>, role: Role, assignedBy: string): Promise<User>;
  update(id: string, changes: Partial<User>): Promise<User | null>;
  delete(id: string): Promise<boolean>;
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

  findRegistrationStats(
    period: RegistrationPeriod,
  ): Promise<RegistrationStatsPoint[]> {
    const bucket = REGISTRATION_BUCKETS[period];
    return this.dataSource.query<RegistrationStatsPoint[]>(`
      WITH periods AS (
        SELECT generate_series(
          date_trunc('${bucket.unit}', CURRENT_TIMESTAMP) - INTERVAL '${bucket.lookback}',
          date_trunc('${bucket.unit}', CURRENT_TIMESTAMP),
          INTERVAL '${bucket.step}'
        ) AS bucket
      ),
      registrations AS (
        SELECT
          date_trunc('${bucket.unit}', account."createdAt") AS bucket,
          COUNT(*)::integer AS count
        FROM users AS account
        WHERE account."createdAt" >= (SELECT MIN(bucket) FROM periods)
          AND account."createdAt" <= CURRENT_TIMESTAMP
        GROUP BY bucket
      )
      SELECT
        to_char(periods.bucket, 'YYYY-MM-DD') AS period,
        COALESCE(registrations.count, 0)::integer AS count
      FROM periods
      LEFT JOIN registrations ON registrations.bucket = periods.bucket
      ORDER BY periods.bucket
    `);
  }

  findRegistrationUsers(period: RegistrationPeriod): Promise<User[]> {
    const bucket = REGISTRATION_BUCKETS[period];
    return this.repository
      .createQueryBuilder('account')
      .leftJoinAndSelect('account.userRoles', 'userRole')
      .leftJoinAndSelect('userRole.role', 'role')
      .where(
        `account.createdAt >= date_trunc('${bucket.unit}', CURRENT_TIMESTAMP) - INTERVAL '${bucket.lookback}'`,
      )
      .andWhere('account.createdAt <= CURRENT_TIMESTAMP')
      .orderBy('account.createdAt', 'DESC')
      .getMany();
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
    const result = await this.repository.delete(id);
    return result.affected === 1;
  }

}

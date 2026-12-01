import {
  Injectable,
  BadRequestException,
  Logger,
  OnApplicationBootstrap,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { UserStatus } from '../../../shared/enums/user-status.enum.js';
import { SystemRoleCode } from '../../../shared/enums/role.enum.js';
import { User } from '../entities/user.entity.js';
import { UserRole } from '../roles/entities/user-role.entity.js';
import { Role } from '../roles/entities/role.entity.js';
import { RolesService } from '../roles/roles.service.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { LoginDto } from './dto/login.dto.js';
import type { AuthenticatedUser } from './interfaces/authenticated-user.interface.js';

@Injectable()
export class AuthService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(UserRole)
    private readonly userRoleRepository: Repository<UserRole>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly rolesService: RolesService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const email = this.config.get<string>('BOOTSTRAP_ADMIN_EMAIL')?.trim();
    const password = this.config.get<string>('BOOTSTRAP_ADMIN_PASSWORD');
    if (!email && !password) {
      this.logger.warn(
        'Bootstrap admin is not configured; protected admin routes cannot be used until one is provisioned',
      );
      return;
    }
    if (!email || !password) {
      throw new Error(
        'Set both BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD',
      );
    }
    if (Buffer.byteLength(password, 'utf8') < 12) {
      throw new Error('BOOTSTRAP_ADMIN_PASSWORD must be at least 12 bytes');
    }
    if (Buffer.byteLength(password, 'utf8') > 72) {
      throw new Error('BOOTSTRAP_ADMIN_PASSWORD must not exceed 72 bytes');
    }

    await this.rolesService.ensureSystemRolesAndPermissions();
    const role = await this.roleRepository.findOneBy({
      code: SystemRoleCode.SUPER_ADMIN,
    });
    if (!role) {
      throw new Error('The SUPER_ADMIN role has not been seeded');
    }

    let user = await this.userRepository.findOneBy({ email: email.toLowerCase() });
    if (!user) {
      user = await this.userRepository.save(
        this.userRepository.create({
          name: 'Super Administrator',
          email: email.toLowerCase(),
          passwordHash: await bcrypt.hash(password, 12),
          status: UserStatus.ACTIVE,
          mustChangePassword: false,
        }),
      );
    }

    const assignment = await this.userRoleRepository.findOneBy({
      userId: user.id,
      roleId: role.id,
    });
    if (!assignment) {
      await this.userRoleRepository.save(
        this.userRoleRepository.create({
          userId: user.id,
          roleId: role.id,
          assignedBy: user.id,
        }),
      );
    }
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email })
      .getOne();

    if (
      !user ||
      user.status === UserStatus.SUSPENDED ||
      (user.lockedUntil && user.lockedUntil > new Date())
    ) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      const failedAttempts = user.failedAttempts + 1;
      await this.userRepository.update(user.id, {
        failedAttempts,
        lockedUntil:
          failedAttempts >= 5
            ? new Date(Date.now() + 15 * 60_000)
            : null,
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    const now = new Date();
    await this.userRepository.update(user.id, {
      status: UserStatus.ACTIVE,
      firstLoginAt: user.firstLoginAt ?? now,
      lastLoginAt: now,
      loginCount: user.loginCount + 1,
      failedAttempts: 0,
      lockedUntil: null,
    });

    const accessToken = await this.issueAccessToken({
      id: user.id,
      email: user.email,
      mustChangePassword: user.mustChangePassword,
    });

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: 900,
      mustChangePassword: user.mustChangePassword,
    };
  }

  async changePassword(
    currentUser: AuthenticatedUser,
    dto: ChangePasswordDto,
  ) {
    if (
      Buffer.byteLength(dto.currentPassword, 'utf8') > 72 ||
      Buffer.byteLength(dto.newPassword, 'utf8') > 72
    ) {
      throw new BadRequestException('Passwords must not exceed 72 UTF-8 bytes');
    }

    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id: currentUser.id })
      .getOne();
    if (!user || !(await bcrypt.compare(dto.currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    await this.userRepository.update(user.id, {
      passwordHash: await bcrypt.hash(dto.newPassword, 12),
      mustChangePassword: false,
    });

    return {
      accessToken: await this.issueAccessToken({
        id: user.id,
        email: user.email,
        mustChangePassword: false,
      }),
      tokenType: 'Bearer',
      expiresIn: 900,
      mustChangePassword: false,
    };
  }

  /**
   * Access token payload: identity plus the user's role and permission codes,
   * so clients (admin UI) can adapt to the user's rights without an extra call.
   * Guards still check roles/permissions against the database on each request:
   * the payload is a 15-minute snapshot, never the source of truth.
   */
  private async issueAccessToken(user: AuthenticatedUser): Promise<string> {
    const [roles, permissions] = await Promise.all([
      this.rolesService.getUserRoleCodes(user.id),
      this.rolesService.getUserPermissionCodes(user.id),
    ]);
    return this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      mustChangePassword: user.mustChangePassword ?? false,
      roles,
      permissions,
    });
  }
}

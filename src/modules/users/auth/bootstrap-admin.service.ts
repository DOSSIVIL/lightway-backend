import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { UserStatus } from '../../../shared/enums/user-status.enum.js';
import { SystemRoleCode } from '../../../shared/enums/role.enum.js';
import { User } from '../entities/user.entity.js';
import { UserRole } from '../roles/entities/user-role.entity.js';
import { Role } from '../roles/entities/role.entity.js';
import { RolesService } from '../roles/roles.service.js';

@Injectable()
export class BootstrapAdminService implements OnApplicationBootstrap {
  private readonly logger = new Logger(BootstrapAdminService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(UserRole)
    private readonly userRoleRepository: Repository<UserRole>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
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

}

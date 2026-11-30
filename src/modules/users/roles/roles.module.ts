import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PermissionsGuard } from '../../../core/common/guards/permissions.guard.js';
import { RolesGuard } from '../../../core/common/guards/roles.guard.js';
import { JwtAuthGuard } from '../../../core/common/guards/jwt-auth.guard.js';
import { PasswordChangeGuard } from '../../../core/common/guards/password-change.guard.js';
import { User } from '../entities/user.entity.js';
import { UserRole } from './entities/user-role.entity.js';
import { Permission } from './entities/permission.entity.js';
import { RolePermission } from './entities/role-permission.entity.js';
import { Role } from './entities/role.entity.js';
import { PermissionsController } from './permissions.controller.js';
import { RolesController } from './roles.controller.js';
import { RolesService } from './roles.service.js';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    TypeOrmModule.forFeature([Role, Permission, RolePermission, UserRole, User]),
  ],
  controllers: [RolesController, PermissionsController],
  providers: [
    RolesService,
    PermissionsGuard,
    RolesGuard,
    JwtAuthGuard,
    PasswordChangeGuard,
  ],
  exports: [
    RolesService,
    PermissionsGuard,
    RolesGuard,
    PasswordChangeGuard,
    TypeOrmModule,
  ],
})
export class RolesModule {}

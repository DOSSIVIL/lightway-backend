import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { ProfileModule } from './profile/profile.module.js';
import { RolesModule } from './roles/roles.module.js';
import { PartnersModule } from './partners/partners.module.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [AuthModule, ProfileModule, RolesModule, PartnersModule],
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}

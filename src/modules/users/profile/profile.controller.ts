import { Controller, Get, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../../core/common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface.js';
import { JwtAuthGuard } from '../../../core/common/guards/jwt-auth.guard.js';
import { PasswordChangeGuard } from '../../../core/common/guards/password-change.guard.js';
import { ProfileService } from './profile.service.js';

@ApiTags('profile')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PasswordChangeGuard)
@Controller('profile')
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get the authenticated user profile' })
  @ApiOkResponse({
    schema: {
      properties: {
        id: { type: 'string', format: 'uuid' },
        name: { type: 'string' },
        email: { type: 'string', format: 'email' },
        avatarUrl: { type: 'string', format: 'uri', nullable: true },
        mobileConsentVersion: { type: 'string', nullable: true },
        mobileConsentAt: { type: 'string', format: 'date-time', nullable: true },
        mobileProfileCompleted: { type: 'boolean' },
        vehicleType: {
          type: 'string',
          enum: ['CAR', 'MOTO', 'BUS', 'TRUCK'],
          nullable: true,
        },
        status: { type: 'string', enum: ['PENDING', 'ACTIVE', 'SUSPENDED'] },
        mustChangePassword: { type: 'boolean' },
        firstLoginAt: { type: 'string', format: 'date-time', nullable: true },
        lastLoginAt: { type: 'string', format: 'date-time', nullable: true },
        loginCount: { type: 'integer' },
        createdAt: { type: 'string', format: 'date-time' },
        roles: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              code: { type: 'string' },
              label: { type: 'string' },
              level: { type: 'integer' },
              expiresAt: { type: 'string', format: 'date-time', nullable: true },
            },
          },
        },
      },
    },
  })
  getCurrentProfile(@CurrentUser() currentUser: AuthenticatedUser) {
    return this.profileService.getCurrentProfile(currentUser.id);
  }
}

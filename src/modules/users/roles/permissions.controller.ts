import { Controller, Get, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { RequirePermissions } from '../../../core/common/decorators/permissions.decorator.js';
import { JwtAuthGuard } from '../../../core/common/guards/jwt-auth.guard.js';
import { PasswordChangeGuard } from '../../../core/common/guards/password-change.guard.js';
import { PermissionsGuard } from '../../../core/common/guards/permissions.guard.js';
import { PermissionResponseDto } from './dto/permission-response.dto.js';
import { RolesService } from './roles.service.js';

@ApiTags('permissions')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PasswordChangeGuard, PermissionsGuard)
@Controller('permissions')
export class PermissionsController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @RequirePermissions('permission:read')
  @ApiOperation({ summary: 'List available permissions' })
  @ApiOkResponse({ type: PermissionResponseDto, isArray: true })
  findAll() {
    return this.rolesService.findAllPermissions();
  }
}

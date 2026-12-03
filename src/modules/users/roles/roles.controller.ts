import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { RequirePermissions } from '../../../core/common/decorators/permissions.decorator.js';
import { JwtAuthGuard } from '../../../core/common/guards/jwt-auth.guard.js';
import { PasswordChangeGuard } from '../../../core/common/guards/password-change.guard.js';
import { PermissionsGuard } from '../../../core/common/guards/permissions.guard.js';
import { AssignPermissionsDto } from './dto/assign-permissions.dto.js';
import { CreateRoleDto } from './dto/create-role.dto.js';
import { RoleResponseDto } from './dto/role-response.dto.js';
import { UpdateRoleDto } from './dto/update-role.dto.js';
import { RolesService } from './roles.service.js';
import { CurrentUser } from '../../../core/common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface.js';
import { ApiConflict, ApiNotFound, ApiProtected, ApiValidationError } from '../../../core/common/swagger/api-errors.js';

@ApiTags('roles')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PasswordChangeGuard, PermissionsGuard)
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @RequirePermissions('role:read')
  @ApiOperation({
    summary: 'List roles and their permissions',
    description: 'Returns every role (system and custom) with its permission codes, highest level first. Required permission: `role:read`.',
  })
  @ApiProtected('role:read')
  @ApiOkResponse({ type: RoleResponseDto, isArray: true })
  findAll() {
    return this.rolesService.findAllRoles();
  }

  @Post()
  @RequirePermissions('role:create')
  @ApiOperation({
    summary: 'Create a custom role',
    description:
      'Creates a custom (non-system) role with its weight (10 to 100) and its permissions, in one transaction. ' +
      'Except for SUPER_ADMIN, the creator must be ADMIN, the weight must stay below 80 and the permissions must be ones the creator has (403). ' +
      'Required permission: `role:create`.',
  })
  @ApiProtected('role:create')
  @ApiValidationError()
  @ApiConflict('A role with this code already exists.')
  @ApiCreatedResponse({ type: RoleResponseDto })
  create(@Body() dto: CreateRoleDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.rolesService.createRole(dto, actor.id);
  }

  @Patch(':id')
  @RequirePermissions('role:update')
  @ApiOperation({
    summary: 'Update a custom role',
    description: 'Updates the label, description or level of a custom role. System roles cannot be modified (403). Required permission: `role:update`.',
  })
  @ApiProtected('role:update')
  @ApiValidationError()
  @ApiNotFound('Role')
  @ApiOkResponse({ type: RoleResponseDto })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateRoleDto,
  ) {
    return this.rolesService.updateRole(id, dto);
  }

  @Delete(':id')
  @RequirePermissions('role:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete an unused custom role',
    description: 'Deletes a custom role that is assigned to nobody. System roles cannot be deleted (403). Required permission: `role:delete`.',
  })
  @ApiProtected('role:delete')
  @ApiNotFound('Role')
  @ApiConflict('The role is still assigned to at least one user.')
  @ApiNoContentResponse()
  async remove(@Param('id', new ParseUUIDPipe()) id: string) {
    await this.rolesService.deleteRole(id);
  }

  @Post(':id/permissions')
  @RequirePermissions('permission:assign')
  @ApiOperation({
    summary: 'Assign permissions to a role',
    description: 'Adds the given permission codes to the role (existing ones are kept). Required permission: `permission:assign`.',
  })
  @ApiProtected('permission:assign')
  @ApiValidationError()
  @ApiNotFound('Role or one of the permissions')
  @ApiOkResponse({ type: RoleResponseDto })
  assignPermissions(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AssignPermissionsDto,
  ) {
    return this.rolesService.assignPermissions(id, dto.permissionCodes);
  }

  @Put(':id/permissions')
  @RequirePermissions('permission:assign')
  @ApiOperation({
    summary: 'Replace all permissions of a role',
    description:
      'Sets exactly the given permission codes on the role (checked boxes of the admin matrix), in one transaction. ' +
      'SUPER_ADMIN cannot be modified (403) and a role keeps at least one permission. Required permission: `permission:assign`.',
  })
  @ApiProtected('permission:assign')
  @ApiValidationError()
  @ApiNotFound('Role or one of the permissions')
  @ApiOkResponse({ type: RoleResponseDto })
  replacePermissions(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AssignPermissionsDto,
  ) {
    return this.rolesService.replacePermissions(id, dto.permissionCodes);
  }

  @Delete(':id/permissions/:permissionId')
  @RequirePermissions('permission:assign')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Revoke a permission from a role',
    description: 'Removes one permission from the role. Required permission: `permission:assign`.',
  })
  @ApiProtected('permission:assign')
  @ApiNotFound('Role, permission or role-permission link')
  @ApiNoContentResponse()
  async revokePermission(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('permissionId', new ParseUUIDPipe()) permissionId: string,
  ) {
    await this.rolesService.revokePermission(id, permissionId);
  }
}

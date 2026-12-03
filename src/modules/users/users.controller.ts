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
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../core/common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../../core/common/decorators/permissions.decorator.js';
import { JwtAuthGuard } from '../../core/common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../../core/common/guards/permissions.guard.js';
import { PasswordChangeGuard } from '../../core/common/guards/password-change.guard.js';
import type { AuthenticatedUser } from './auth/interfaces/authenticated-user.interface.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { ListUsersQueryDto } from './dto/list-users-query.dto.js';
import { RegistrationStatsQueryDto } from './dto/registration-stats-query.dto.js';
import { RegistrationStatsResponseDto } from './dto/registration-stats-response.dto.js';
import { AssignUserRoleDto } from './roles/dto/assign-user-role.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UpdateUserStatusDto } from './dto/update-user-status.dto.js';
import { UserResponseDto } from './dto/user-response.dto.js';
import { UsersPageResponseDto } from './dto/users-page-response.dto.js';
import { UsersService } from './users.service.js';
import { ApiConflict, ApiNotFound, ApiProtected, ApiValidationError } from '../../core/common/swagger/api-errors.js';

@ApiTags('users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PasswordChangeGuard, PermissionsGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @RequirePermissions('user:read')
  @ApiOperation({ summary: 'List users with pagination and optional filters' })
  @ApiOkResponse({ type: UsersPageResponseDto })
  findAll(@Query() query: ListUsersQueryDto) {
    return this.usersService.findAll(query);
  }

  @Get('analytics/registrations')
  @RequirePermissions('user:read')
  @ApiOperation({ summary: 'Get account creation counts by time period' })
  @ApiOkResponse({ type: RegistrationStatsResponseDto })
  registrationStats(@Query() query: RegistrationStatsQueryDto) {
    return this.usersService.getRegistrationStats(query.period);
  }

  @Get('analytics/registrations/export')
  @RequirePermissions('user:read', 'stats:export')
  @ApiOperation({ summary: 'Export registration statistics and users to Excel' })
  @ApiProduces(
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  @ApiOkResponse({
    description: 'Excel workbook containing the selected period and users',
    schema: { type: 'string', format: 'binary' },
  })
  async exportRegistrationData(
    @Query() query: RegistrationStatsQueryDto,
  ): Promise<StreamableFile> {
    const file = await this.usersService.exportRegistrationWorkbook(
      query.period,
    );
    const date = new Date().toISOString().slice(0, 10);
    return new StreamableFile(file, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: `attachment; filename="lightway-utilisateurs-${query.period}-${date}.xlsx"`,
    });
  }

  @Get(':id')
  @RequirePermissions('user:read')
  @ApiOperation({ summary: 'Get a user by ID' })
  @ApiOkResponse({ type: UserResponseDto })
  findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.usersService.findOne(id);
  }

  @Post()
  @RequirePermissions('user:create')
  @ApiOperation({ summary: 'Create a user' })
  @ApiCreatedResponse({ type: UserResponseDto })
  create(
    @Body() dto: CreateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.usersService.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions('user:update')
  @ApiOperation({ summary: 'Update a user' })
  @ApiOkResponse({ type: UserResponseDto })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.usersService.update(id, dto);
  }

  @Delete(':id')
  @RequirePermissions('user:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a user' })
  @ApiNoContentResponse()
  async remove(@Param('id', new ParseUUIDPipe()) id: string) {
    await this.usersService.remove(id);
  }

  @Post(':id/roles')
  @RequirePermissions('user:assign_role')
  @ApiOperation({
    summary: 'Assign a role to a user',
    description: 'Gives the user an additional role, optionally until `expiresAt`. An ADMIN can only assign roles below its own level and within its own permissions (403). To replace a role, assign the new one then revoke the old one. Required permission: `user:assign_role`.',
  })
  @ApiProtected('user:assign_role')
  @ApiValidationError()
  @ApiNotFound('User or role')
  @ApiConflict('The user already has this role, or expiresAt is in the past.')
  @ApiOkResponse({ type: UserResponseDto })
  assignRole(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AssignUserRoleDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.usersService.assignRole(
      actor.id,
      id,
      dto.roleCode,
      dto.expiresAt ? new Date(dto.expiresAt) : null,
    );
  }

  @Delete(':id/roles/:roleId')
  @RequirePermissions('user:assign_role')
  @ApiOperation({
    summary: 'Revoke a role from a user',
    description: 'Removes one role from the user. A user always keeps at least one active role. Required permission: `user:assign_role`.',
  })
  @ApiProtected('user:assign_role')
  @ApiNotFound('User, or role not assigned to the user')
  @ApiConflict('This is the last active role of the user.')
  @ApiOkResponse({ type: UserResponseDto })
  revokeRole(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('roleId', new ParseUUIDPipe()) roleId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.usersService.revokeRole(actor.id, id, roleId);
  }

  @Patch(':id/status')
  @RequirePermissions('user:update')
  @ApiOperation({ summary: 'Activate or suspend a user' })
  @ApiOkResponse({ type: UserResponseDto })
  setStatus(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.usersService.setStatus(id, dto.status);
  }

  @Get(':id/connection-status')
  @RequirePermissions('user:read')
  @ApiOperation({ summary: 'Get a user connection status' })
  @ApiOkResponse()
  connectionStatus(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.usersService.connectionStatus(id);
  }
}

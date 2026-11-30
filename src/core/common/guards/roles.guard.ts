import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { REQUIRED_ROLES_KEY } from '../decorators/roles.decorator.js';
import type { AuthenticatedUser } from '../../../modules/users/auth/interfaces/authenticated-user.interface.js';
import { RolesService } from '../../../modules/users/roles/roles.service.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rolesService: RolesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      REQUIRED_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredRoles?.length) {
      return true;
    }

    const request = context.switchToHttp().getRequest<
      Request & { user?: AuthenticatedUser }
    >();
    if (!request.user) {
      throw new UnauthorizedException();
    }

    const assignedRoles = await this.rolesService.getUserRoleCodes(
      request.user.id,
    );
    if (!requiredRoles.some((role) => assignedRoles.includes(role))) {
      throw new ForbiddenException('You do not have a required role');
    }
    return true;
  }
}
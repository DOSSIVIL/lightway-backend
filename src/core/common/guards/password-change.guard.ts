import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../../../modules/users/auth/interfaces/authenticated-user.interface.js';

@Injectable()
export class PasswordChangeGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<
      Request & { user?: AuthenticatedUser }
    >();
    if (request.user?.mustChangePassword) {
      throw new ForbiddenException('You must change your password first');
    }
    return true;
  }
}

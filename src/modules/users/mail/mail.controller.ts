import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../../../core/common/decorators/public.decorator.js';
import { RequirePermissions } from '../../../core/common/decorators/permissions.decorator.js';
import { JwtAuthGuard } from '../../../core/common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../../../core/common/guards/permissions.guard.js';
import { PasswordChangeGuard } from '../../../core/common/guards/password-change.guard.js';
import { ConfirmPasswordResetDto } from './dto/confirm-password-reset.dto.js';
import { RequestPasswordResetDto } from './dto/request-password-reset.dto.js';
import { SendNotificationDto } from './dto/send-notification.dto.js';
import { SendWelcomeDto } from './dto/send-welcome.dto.js';
import { MailService } from './mail.service.js';

@ApiTags('mail')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PasswordChangeGuard, PermissionsGuard)
@Controller('mail')
export class MailController {
  constructor(private readonly mailService: MailService) {}

  @Post('welcome')
  @RequirePermissions('user:create')
  @ApiOperation({ summary: 'Send a welcome email to an existing user' })
  @ApiOkResponse({ description: 'Welcome email sent' })
  sendWelcome(@Body() dto: SendWelcomeDto) {
    return this.mailService.sendWelcome(dto.userId, dto.temporaryPassword);
  }

  @Post('reset-password')
  @Public()
  @ApiOperation({ summary: 'Request a password reset email' })
  @ApiOkResponse({
    description: 'The response does not reveal whether the account exists',
  })
  requestPasswordReset(@Body() dto: RequestPasswordResetDto) {
    return this.mailService.requestPasswordReset(dto.email);
  }

  @Post('reset-password/confirm')
  @Public()
  @ApiOperation({ summary: 'Set a new password with a valid reset token' })
  @ApiOkResponse({ description: 'Password has been reset' })
  confirmPasswordReset(@Body() dto: ConfirmPasswordResetDto) {
    return this.mailService.confirmPasswordReset(dto);
  }

  @Post('notification')
  @RequirePermissions('user:update')
  @ApiOperation({ summary: 'Send an administrative notification to a user' })
  @ApiOkResponse({ description: 'Notification email sent' })
  sendNotification(@Body() dto: SendNotificationDto) {
    return this.mailService.sendNotification(dto);
  }
}

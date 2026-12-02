import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Mailer } from '@nestjs/mail';
import { createHash, randomBytes } from 'node:crypto';
import { ConfirmPasswordResetDto } from './dto/confirm-password-reset.dto.js';
import { SendNotificationDto } from './dto/send-notification.dto.js';
import { NotificationMail } from './mails/notification.mail.js';
import { PasswordResetMail } from './mails/password-reset.mail.js';
import { WelcomeMail } from './mails/welcome.mail.js';
import { UsersService } from '../users.service.js';

@Injectable()
export class MailService {
  constructor(
    private readonly mailer: Mailer,
    private readonly usersService: UsersService,
    private readonly config: ConfigService,
  ) {}

  async sendWelcome(
    userId: string,
    temporaryPassword?: string,
  ): Promise<{ message: string }> {
    if (
      temporaryPassword &&
      Buffer.byteLength(temporaryPassword, 'utf8') > 72
    ) {
      throw new BadRequestException(
        'Temporary password must not exceed 72 UTF-8 bytes',
      );
    }

    const user = await this.usersService.requireUser(userId);
    const activeRoles =
      user.userRoles
        ?.filter(({ expiresAt }) => !expiresAt || expiresAt > new Date())
        .map(({ role }) => `${role.label} (${role.code})`) ?? [];
    const roles =
      activeRoles.length > 0 ? activeRoles.join(', ') : 'Aucun rôle attribué';
    const loginUrl = new URL(
      '/login',
      this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:4200',
    ).toString();
    const credentialInstructions = temporaryPassword
      ? `Mot de passe temporaire : ${temporaryPassword}. Vous devrez le changer après votre première connexion.`
      : 'Votre mot de passe temporaire vous sera communiqué par votre administrateur.';

    await this.mailer.send(WelcomeMail, {
      to: { name: user.name, address: user.email },
      data: {
        name: user.name,
        loginIdentifier: user.email,
        roles,
        loginUrl,
        mustChangePassword: user.mustChangePassword,
        credentialInstructions,
      },
    });

    return { message: 'Welcome email sent' };
  }

  async requestPasswordReset(email: string): Promise<{ message: string }> {
    const user = await this.usersService.findByEmail(email);
    if (!user) {
      return {
        message: 'If the account exists, a password reset email has been sent',
      };
    }

    const token = randomBytes(32).toString('base64url');
    const tokenHash = this.hashToken(token);
    const expiresInMinutes = Number(
      this.config.get<string>('PASSWORD_RESET_TTL_MINUTES') ?? 30,
    );
    if (!Number.isInteger(expiresInMinutes) || expiresInMinutes < 1) {
      throw new Error('PASSWORD_RESET_TTL_MINUTES must be a positive integer');
    }
    const expiresAt = new Date(Date.now() + expiresInMinutes * 60_000);
    await this.usersService.savePasswordResetToken(
      user.id,
      tokenHash,
      expiresAt,
    );

    const resetUrl = new URL(
      '/reset-password',
      this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:4200',
    );
    resetUrl.searchParams.set('token', token);

    try {
      await this.mailer.send(PasswordResetMail, {
        to: { name: user.name, address: user.email },
        data: {
          name: user.name,
          resetUrl: resetUrl.toString(),
          expiresInMinutes,
        },
      });
    } catch (error) {
      await this.usersService.clearPasswordResetToken(user.id, tokenHash);
      throw error;
    }

    return {
      message: 'If the account exists, a password reset email has been sent',
    };
  }

  async confirmPasswordReset(
    dto: ConfirmPasswordResetDto,
  ): Promise<{ message: string }> {
    await this.usersService.resetPassword(
      this.hashToken(dto.token),
      dto.password,
    );
    return { message: 'Password has been reset' };
  }

  async sendNotification(
    dto: SendNotificationDto,
  ): Promise<{ message: string }> {
    const user = await this.usersService.requireUser(dto.userId);

    await this.mailer.send(NotificationMail, {
      to: { name: user.name, address: user.email },
      data: {
        name: user.name,
        subject: dto.subject,
        message: dto.message,
      },
    });

    return { message: 'Notification email sent' };
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}

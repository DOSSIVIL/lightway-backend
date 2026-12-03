import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Mailer } from '@nestjs/mail';
import { SendNotificationDto } from './dto/send-notification.dto.js';
import { NotificationMail } from './mails/notification.mail.js';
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
}

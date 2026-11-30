import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  FileMailTransport,
  FileTemplateEngine,
  MailModule,
  SmtpTransport,
} from '@nestjs/mail';
import { join } from 'node:path';
import { AuthModule } from './auth/auth.module.js';
import { ProfileModule } from './profile/profile.module.js';
import { RolesModule } from './roles/roles.module.js';
import { PartnersModule } from './partners/partners.module.js';
import { User } from './entities/user.entity.js';
import { MailController } from './mail/mail.controller.js';
import { MailService } from './mail/mail.service.js';
import { NotificationMail } from './mail/mails/notification.mail.js';
import { PasswordResetMail } from './mail/mails/password-reset.mail.js';
import { WelcomeMail } from './mail/mails/welcome.mail.js';
import { UsersRepository } from './users.repository.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([User]),
    MailModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const mailTransport = config.get<string>('MAIL_TRANSPORT') ?? 'file';
        let transport;

        if (mailTransport === 'smtp') {
          const gmailUser = config.get<string>('GMAIL_USER');
          const gmailAppPassword = config.get<string>('GMAIL_APP_PASSWORD');
          if (!gmailUser || !gmailAppPassword) {
            throw new Error(
              'GMAIL_USER and GMAIL_APP_PASSWORD are required when MAIL_TRANSPORT is "smtp"',
            );
          }
          transport = new SmtpTransport({
            url: `smtp://${encodeURIComponent(gmailUser)}:${encodeURIComponent(gmailAppPassword)}@smtp.gmail.com:587`,
            pool: true,
          });
        } else if (mailTransport === 'file') {
          transport = new FileMailTransport({
            directory: config.get<string>('MAIL_DIRECTORY') ?? 'var/mail',
          });
        } else {
          throw new Error('MAIL_TRANSPORT must be either "file" or "smtp"');
        }

        return {
          transport,
          templates: new FileTemplateEngine({
            dir: join(import.meta.dirname, 'mail/templates'),
            layout: 'layout',
            cache: config.get<string>('NODE_ENV') === 'production',
          }),
          from:
            config.get<string>('MAIL_FROM')?.trim() ||
            config.get<string>('GMAIL_USER')?.trim() ||
            'Lightway Cameroon <no-reply@lightway.local>',
        };
      },
    }),
    AuthModule,
    ProfileModule,
    RolesModule,
    PartnersModule,
  ],
  controllers: [UsersController, MailController],
  providers: [
    UsersService,
    UsersRepository,
    MailService,
    WelcomeMail,
    PasswordResetMail,
    NotificationMail,
  ],
  exports: [UsersService, UsersRepository],
})
export class UsersModule {}

import { Injectable } from '@nestjs/common';
import type { Mailable } from '@nestjs/mail';

export interface PasswordResetMailData {
  name: string;
  resetUrl: string;
  expiresInMinutes: number;
}

@Injectable()
export class PasswordResetMail implements Mailable<PasswordResetMailData> {
  render(data: PasswordResetMailData) {
    return {
      subject: 'Réinitialisation de votre mot de passe',
      template: 'password-reset',
      context: data,
    };
  }
}

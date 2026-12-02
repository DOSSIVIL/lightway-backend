import { Injectable } from '@nestjs/common';
import type { Mailable } from '@nestjs/mail';

export interface WelcomeMailData {
  name: string;
  loginIdentifier: string;
  roles: string;
  loginUrl: string;
  mustChangePassword: boolean;
  credentialInstructions: string;
}

@Injectable()
export class WelcomeMail implements Mailable<WelcomeMailData> {
  render(data: WelcomeMailData) {
    return {
      subject: 'Bienvenue chez LightWay Cameroon',
      template: 'welcome',
      context: data,
    };
  }
}

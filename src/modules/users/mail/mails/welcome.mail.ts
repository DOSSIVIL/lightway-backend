import { Injectable } from '@nestjs/common';
import type { Mailable } from '@nestjs/mail';

export interface WelcomeMailData {
  name: string;
}

@Injectable()
export class WelcomeMail implements Mailable<WelcomeMailData> {
  render(data: WelcomeMailData) {
    return {
      subject: 'Bienvenue chez Lightway Cameroon',
      template: 'welcome',
      context: data,
    };
  }
}

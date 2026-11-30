import { Injectable } from '@nestjs/common';
import type { Mailable } from '@nestjs/mail';

export interface NotificationMailData {
  name: string;
  subject: string;
  message: string;
}

@Injectable()
export class NotificationMail implements Mailable<NotificationMailData> {
  render(data: NotificationMailData) {
    return {
      subject: data.subject,
      template: 'notification',
      context: data,
    };
  }
}

import nodemailer, { type Transporter } from 'nodemailer';
import type { Environment } from '../../config/environment.js';

export interface SendMailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface MailService {
  send(input: SendMailInput): Promise<void>;
}

export function createMailService(environment: Environment): MailService {
  const transporter: Transporter = nodemailer.createTransport({
    host: environment.MAIL_HOST,
    port: environment.MAIL_PORT,
    secure: environment.MAIL_SECURE,
    auth:
      environment.MAIL_USER && environment.MAIL_PASSWORD
        ? {
            user: environment.MAIL_USER,
            pass: environment.MAIL_PASSWORD,
          }
        : undefined,
  });

  return {
    async send(input) {
      await transporter.sendMail({
        from: environment.MAIL_FROM,
        ...input,
      });
    },
  };
}

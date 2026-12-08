import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { createTransport } from 'nodemailer';
import { MailModule } from './mail.module';
import { MailService } from './mail.service';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

describe('MailModule', () => {
  const createTransportMock = jest.mocked(createTransport);

  beforeEach(() => {
    jest.clearAllMocks();
    createTransportMock.mockReturnValue({
      sendMail: jest.fn(),
    } as unknown as ReturnType<typeof createTransport>);
  });

  it.each([
    ['465', true],
    ['587', false],
  ])('configura el puerto %s con secure=%s', async (port, secure) => {
    const module = await Test.createTestingModule({ imports: [MailModule] })
      .overrideProvider(ConfigService)
      .useValue(
        new ConfigService({
          MAIL_HOST: 'smtp.example.com',
          MAIL_PORT: port,
          MAIL_USER: 'smtp@example.com',
          MAIL_PASS: 'test-only-password',
        }),
      )
      .compile();

    try {
      expect(module.get(MailService)).toBeInstanceOf(MailService);
      expect(createTransportMock).toHaveBeenCalledWith({
        host: 'smtp.example.com',
        port: Number(port),
        secure,
        auth: {
          user: 'smtp@example.com',
          pass: 'test-only-password',
        },
      });
    } finally {
      await module.close();
    }
  });
});

import { ConfigService } from '@nestjs/config';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Transporter } from 'nodemailer';
import { MailService } from './mail.service';

jest.mock('node:fs/promises', () => ({ readFile: jest.fn() }));

describe('MailService', () => {
  const recipient = 'usuario@example.com';
  const readFileMock = jest.mocked(readFile);
  const actualFs =
    jest.requireActual<typeof import('node:fs/promises')>('node:fs/promises');
  let sendMail: jest.Mock<Promise<{ messageId: string }>, [unknown]>;
  let service: MailService;

  beforeEach(() => {
    readFileMock.mockReset();
    readFileMock.mockImplementation(actualFs.readFile);
    sendMail = jest
      .fn<Promise<{ messageId: string }>, [unknown]>()
      .mockResolvedValue({ messageId: 'test-message' });
    service = new MailService(
      { sendMail } as unknown as Transporter,
      new ConfigService({
        MAIL_FROM: 'Tienda <tienda@example.com>',
        MAIL_USER: 'smtp@example.com',
      }),
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renderiza la plantilla real con el OTP y el remitente configurado', async () => {
    await service.sendOtpEmail(recipient, '123456');

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'Tienda <tienda@example.com>',
        to: recipient,
        subject: 'Código de inicio de sesión',
      }),
    );
    const message = sendMail.mock.calls[0][0] as { html: string };
    expect(message.html).toContain('123456');
    expect(message.html).toContain('<html lang="es">');
    expect(message.html).not.toContain('{{otpCode}}');
  });

  it('utiliza MAIL_USER cuando MAIL_FROM no está definido', async () => {
    service = new MailService(
      { sendMail } as unknown as Transporter,
      new ConfigService({ MAIL_USER: 'smtp@example.com' }),
    );

    await service.sendOtpEmail(recipient, '654321');

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ from: 'smtp@example.com' }),
    );
  });

  it('escapa HTML en el contenido que inserta en la plantilla', async () => {
    await service.sendOtpEmail(recipient, '<script>alert(1)</script>');

    const message = sendMail.mock.calls[0][0] as { html: string };
    expect(message.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(message.html).not.toContain('<script>');
  });

  it('busca la plantilla en src si no está junto al archivo compilado', async () => {
    const missing = Object.assign(new Error('missing template'), {
      code: 'ENOENT',
    });
    readFileMock
      .mockRejectedValueOnce(missing)
      .mockResolvedValueOnce('Código: {{otpCode}}');

    await service.sendOtpEmail(recipient, '123456');

    expect(readFileMock).toHaveBeenNthCalledWith(
      2,
      join(process.cwd(), 'src', 'mail', 'template', 'otp.hbs'),
      'utf8',
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ html: 'Código: 123456' }),
    );
  });

  it('informa la ausencia de la plantilla sin intentar enviar correo', async () => {
    readFileMock.mockRejectedValue(
      Object.assign(new Error('missing template'), {
        code: 'ENOENT',
      }),
    );

    await expect(service.sendOtpEmail(recipient, '123456')).rejects.toThrow(
      'No se encontró la plantilla de correo OTP.',
    );
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('propaga errores de lectura distintos de archivo inexistente', async () => {
    const error = Object.assign(new Error('permission denied'), {
      code: 'EACCES',
    });
    readFileMock.mockRejectedValue(error);

    await expect(service.sendOtpEmail(recipient, '123456')).rejects.toBe(error);
    expect(readFileMock).toHaveBeenCalledTimes(1);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('propaga un fallo del transporte para no reportar un envío exitoso', async () => {
    const error = new Error('SMTP unavailable');
    sendMail.mockRejectedValueOnce(error);

    await expect(service.sendOtpEmail(recipient, '123456')).rejects.toBe(error);
  });
});

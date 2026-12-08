import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { MailService } from '../mail/mail.service';
import { UsuarioEntity } from '../usuarios/entities/usuario.entity';
import { UsuariosService } from '../usuarios/usuarios.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const usuarios = {
    createUsuario: jest.fn(),
    findByEmail: jest.fn(),
    saveOtpCode: jest.fn(),
    cleanOtpCode: jest.fn(),
  };
  const jwt = { signAsync: jest.fn() };
  const mail = { sendOtpEmail: jest.fn() };
  let service: AuthService;
  let usuario: UsuarioEntity;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new AuthService(
      usuarios as unknown as UsuariosService,
      jwt as unknown as JwtService,
      mail as unknown as MailService,
    );
    usuario = {
      id: 1,
      email: 'ana@example.com',
      activo: true,
      rol: { nombre: 'Cliente' },
      otpCode: '123456',
      otpExpiresAt: new Date(Date.now() + 60_000),
    } as UsuarioEntity;
    jwt.signAsync.mockResolvedValue('signed-token');
  });

  it('hashes a registration password before saving it', async () => {
    const dto = {
      nombre: 'Ana',
      email: usuario.email,
      password: 'Secreto123',
      rolId: 1,
    };
    usuarios.createUsuario.mockResolvedValue({ id: 1, email: usuario.email });

    const result = await service.register(dto);
    const [saved] = usuarios.createUsuario.mock.calls[0] as [typeof dto];

    expect(saved.password).not.toBe(dto.password);
    expect(await bcrypt.compare(dto.password, saved.password)).toBe(true);
    expect(result.user).not.toHaveProperty('password');
  });

  it('issues a JWT after a valid password login', async () => {
    usuario.password = await bcrypt.hash('Secreto123', 4);
    usuarios.findByEmail.mockResolvedValue(usuario);

    const result = await service.login({
      email: usuario.email,
      password: 'Secreto123',
    });

    expect(usuarios.findByEmail).toHaveBeenCalledWith(usuario.email, true);
    expect(jwt.signAsync).toHaveBeenCalledWith({
      sub: 1,
      email: usuario.email,
      rol: 'Cliente',
    });
    expect(result.access_token).toBe('signed-token');
  });

  it.each(['missing', 'inactive', 'wrong-password'])(
    'rejects a %s password login without issuing a JWT',
    async (scenario) => {
      usuario.password = await bcrypt.hash('Secreto123', 4);
      if (scenario === 'inactive') usuario.activo = false;
      usuarios.findByEmail.mockResolvedValue(
        scenario === 'missing' ? null : usuario,
      );

      await expect(
        service.login({ email: usuario.email, password: 'incorrect' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(jwt.signAsync).not.toHaveBeenCalled();
    },
  );

  it('stores and emails the same six-digit OTP with a ten-minute expiry', async () => {
    usuarios.findByEmail.mockResolvedValue(usuario);
    const started = Date.now();

    await service.solicitarCodigoOtp({ email: usuario.email });

    const [id, code, expiresAt] = usuarios.saveOtpCode.mock.calls[0] as [
      number,
      string,
      Date,
    ];
    expect(id).toBe(1);
    expect(code).toMatch(/^\d{6}$/);
    expect(expiresAt.getTime()).toBeGreaterThanOrEqual(started + 600_000);
    expect(expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 600_000);
    expect(mail.sendOtpEmail).toHaveBeenCalledWith(usuario.email, code);
  });

  it.each(['missing', 'inactive'])(
    'does not send an OTP to a %s account',
    async (scenario) => {
      if (scenario === 'inactive') usuario.activo = false;
      usuarios.findByEmail.mockResolvedValue(
        scenario === 'missing' ? null : usuario,
      );

      await expect(
        service.solicitarCodigoOtp({ email: usuario.email }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(mail.sendOtpEmail).not.toHaveBeenCalled();
      expect(usuarios.saveOtpCode).not.toHaveBeenCalled();
    },
  );

  it('consumes a valid OTP before issuing a JWT', async () => {
    usuarios.findByEmail.mockResolvedValue(usuario);

    const result = await service.loginOtp({
      email: usuario.email,
      otpcode: '123456',
    });

    expect(usuarios.cleanOtpCode).toHaveBeenCalledWith(
      1,
      '123456',
      usuario.otpExpiresAt,
    );
    expect(usuarios.cleanOtpCode.mock.invocationCallOrder[0]).toBeLessThan(
      jwt.signAsync.mock.invocationCallOrder[0],
    );
    expect(result.access_token).toBe('signed-token');
  });

  it.each(['missing', 'inactive', 'invalid', 'expired', 'consumed'])(
    'rejects a %s OTP without issuing a JWT',
    async (scenario) => {
      if (scenario === 'inactive') usuario.activo = false;
      if (scenario === 'invalid') usuario.otpCode = '654321';
      if (scenario === 'expired') {
        usuario.otpExpiresAt = new Date(Date.now() - 1);
      }
      if (scenario === 'consumed') usuario.otpCode = null;
      usuarios.findByEmail.mockResolvedValue(
        scenario === 'missing' ? null : usuario,
      );

      await expect(
        service.loginOtp({ email: usuario.email, otpcode: '123456' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(jwt.signAsync).not.toHaveBeenCalled();
      expect(usuarios.cleanOtpCode).not.toHaveBeenCalled();
    },
  );

  it('does not issue a JWT if a concurrent request consumed the OTP', async () => {
    usuarios.findByEmail.mockResolvedValue(usuario);
    usuarios.cleanOtpCode.mockRejectedValue(new UnauthorizedException());

    await expect(
      service.loginOtp({ email: usuario.email, otpcode: '123456' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });
});

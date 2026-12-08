import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { UsuarioEntity } from '../usuarios/entities/usuario.entity';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

describe('AuthController', () => {
  it('does not expose password or OTP secrets in the profile', () => {
    const controller = new AuthController({} as AuthService);
    const usuario = {
      id: 1,
      nombre: 'Ana',
      email: 'ana@example.com',
      activo: true,
      rolId: 1,
      password: 'hashed-password',
      otpCode: '123456',
      otpExpiresAt: new Date(Date.now() + 60_000),
    } as UsuarioEntity;

    const response = controller.getPerfil(usuario);

    expect(response.usuario).toMatchObject({
      id: 1,
      email: 'ana@example.com',
      activo: true,
    });
    expect(response.usuario).not.toHaveProperty('password');
    expect(response.usuario).not.toHaveProperty('otpCode');
    expect(response.usuario).not.toHaveProperty('otpExpiresAt');
  });

  it('documents email and password as separate login fields', async () => {
    const module = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: {} }],
    }).compile();
    const app = module.createNestApplication();

    try {
      const document = SwaggerModule.createDocument(
        app,
        new DocumentBuilder().setTitle('Auth test').setVersion('1').build(),
      );
      expect(document.components?.schemas?.LoginDto).toMatchObject({
        required: ['email', 'password'],
        properties: {
          email: { format: 'email' },
          password: { format: 'password', writeOnly: true },
        },
      });
    } finally {
      await app.close();
    }
  });
});

import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UsuarioEntity } from '../../usuarios/entities/usuario.entity';
import { UsuariosService } from '../../usuarios/usuarios.service';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  const usuarios = { findOne: jest.fn() };
  let strategy: JwtStrategy;

  beforeEach(() => {
    jest.resetAllMocks();
    strategy = new JwtStrategy(
      new ConfigService({ JWT_SECRET: 'test-only-jwt-secret' }),
      usuarios as unknown as UsuariosService,
    );
  });

  it('loads the active user from the token subject', async () => {
    const usuario = { id: 1, activo: true } as UsuarioEntity;
    usuarios.findOne.mockResolvedValue(usuario);

    await expect(
      strategy.validate({ sub: 1, email: 'ana@example.com', rol: 'Cliente' }),
    ).resolves.toBe(usuario);
    expect(usuarios.findOne).toHaveBeenCalledWith(1);
  });

  it.each([null, { id: 1, activo: false }])(
    'rejects a token whose account is missing or inactive (%j)',
    async (usuario) => {
      usuarios.findOne.mockResolvedValue(usuario);

      await expect(
        strategy.validate({ sub: 1, email: 'ana@example.com', rol: 'Cliente' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    },
  );
});

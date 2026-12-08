import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { RolService } from '../rol/rol.service';
import { UsuarioEntity } from './entities/usuario.entity';
import { UsuariosService } from './usuarios.service';

describe('UsuariosService', () => {
  const repository = {
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
  };
  const roles = { findOne: jest.fn() };
  let service: UsuariosService;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new UsuariosService(
      repository as unknown as Repository<UsuarioEntity>,
      roles as unknown as RolService,
    );
  });

  it('returns a conflict for an already registered email', async () => {
    jest
      .spyOn(service, 'findByEmail')
      .mockResolvedValue({ id: 1 } as UsuarioEntity);

    await expect(
      service.createUsuario({
        nombre: 'Ana',
        email: 'ana@example.com',
        password: 'hashed-password',
        rolId: 1,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('omits the password from a successfully created user', async () => {
    jest.spyOn(service, 'findByEmail').mockResolvedValue(null);
    roles.findOne.mockResolvedValue({ id: 1, nombre: 'Cliente' });
    repository.create.mockImplementation((value: unknown) => value);
    repository.save.mockResolvedValue({
      id: 1,
      email: 'ana@example.com',
      password: 'hashed-password',
    });

    const result = await service.createUsuario({
      nombre: 'Ana',
      email: 'ana@example.com',
      password: 'hashed-password',
      rolId: 1,
    });

    expect(result).toEqual({ id: 1, email: 'ana@example.com' });
  });

  it('consumes an OTP only if the stored code and expiry still match', async () => {
    const expiresAt = new Date(Date.now() + 60_000);
    repository.findOne.mockResolvedValue({ id: 1 });
    repository.update.mockResolvedValue({ affected: 1 });

    await service.cleanOtpCode(1, '123456', expiresAt);

    expect(repository.update).toHaveBeenCalledWith(
      { id: 1, otpCode: '123456', otpExpiresAt: expiresAt },
      { otpCode: null, otpExpiresAt: null },
    );
  });

  it('rejects an OTP that another request already consumed', async () => {
    const expiresAt = new Date(Date.now() + 60_000);
    repository.findOne.mockResolvedValue({ id: 1 });
    repository.update
      .mockResolvedValueOnce({ affected: 1 })
      .mockResolvedValueOnce({ affected: 0 });

    await service.cleanOtpCode(1, '123456', expiresAt);
    await expect(
      service.cleanOtpCode(1, '123456', expiresAt),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { CreateUserDto } from '../../usuarios/dto/create-user.dto';
import { LoginOtpDto } from './login-otp.dto';
import { RegisterDto } from './register.dto';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

describe.each([
  ['RegisterDto', RegisterDto],
  ['CreateUserDto', CreateUserDto],
] as const)('%s validation', (_name, metatype) => {
  const valid = {
    nombre: 'Ana',
    email: 'ana@example.com',
    password: 'Secreto123',
    rolId: 1,
  };

  it.each([
    { nombre: 'a'.repeat(101) },
    {
      email: `${'a'.repeat(60)}@${'b'.repeat(60)}.${'c'.repeat(26)}.co`,
    },
    { rolId: 1.5 },
    { rolId: -1 },
    { rolId: 0 },
  ])('rejects values outside the database constraints: %j', async (invalid) => {
    await expect(
      pipe.transform({ ...valid, ...invalid }, { type: 'body', metatype }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('accepts the maximum supported name and email lengths', async () => {
    const payload = {
      ...valid,
      nombre: 'a'.repeat(100),
      email: `${'a'.repeat(60)}@${'b'.repeat(60)}.${'c'.repeat(25)}.co`,
    };

    await expect(
      pipe.transform(payload, { type: 'body', metatype }),
    ).resolves.toMatchObject(payload);
  });
});

describe('LoginOtpDto validation', () => {
  it.each(['12345', '1234567', 'abcdef', '123 45'])(
    'rejects an OTP that is not exactly six digits: %s',
    async (otpcode) => {
      await expect(
        pipe.transform(
          { email: 'ana@example.com', otpcode },
          { type: 'body', metatype: LoginOtpDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    },
  );

  it('accepts a six-digit OTP with leading zeroes', async () => {
    const payload = { email: 'ana@example.com', otpcode: '000001' };

    await expect(
      pipe.transform(payload, { type: 'body', metatype: LoginOtpDto }),
    ).resolves.toMatchObject(payload);
  });
});

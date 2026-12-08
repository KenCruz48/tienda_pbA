import { INestApplication, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { DatabaseModule } from '../src/database/database.module';
import { Categoria } from '../src/categorias/entities/categoria.entity';
import { Producto } from '../src/productos/entities/producto.entity';
import { RolEntity } from '../src/rol/entities/rol.entity';
import { UsuarioEntity } from '../src/usuarios/entities/usuario.entity';

@Module({})
class TestDatabaseModule {}

describe('Tienda API (HTTP con persistencia y correo simulados)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;
  const usuario = {
    id: 1,
    nombre: 'Ana Pérez',
    email: 'ana@example.com',
    activo: true,
    rolId: 1,
    rol: { id: 1, nombre: 'Cliente' },
  };
  const rolesQuery = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(null),
    getMany: jest.fn().mockResolvedValue([]),
  };
  const usuariosQuery = {
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(null),
  };
  const usuariosRepository = {
    findOne: jest.fn(),
    createQueryBuilder: jest.fn().mockReturnValue(usuariosQuery),
    create: jest.fn((data: Partial<UsuarioEntity>) => data),
    save: jest.fn((data: Partial<UsuarioEntity>) =>
      Promise.resolve({ ...data, id: 1, activo: true, rolId: 1 }),
    ),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
  };
  const transporter = { sendMail: jest.fn() };

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideModule(DatabaseModule)
      .useModule(TestDatabaseModule)
      .overrideProvider(ConfigService)
      .useValue(
        new ConfigService({
          JWT_SECRET: 'test-only-jwt-secret',
          JWT_EXPIRES_IN: '1h',
          MAIL_USER: 'test@example.com',
          MAIL_FROM: 'test@example.com',
        }),
      )
      .overrideProvider('MAIL_TRANSPORTER')
      .useValue(transporter)
      .overrideProvider(getRepositoryToken(Categoria))
      .useValue({
        find: jest.fn().mockResolvedValue([]),
        findOne: jest.fn().mockResolvedValue(null),
      })
      .overrideProvider(getRepositoryToken(Producto))
      .useValue({
        find: jest.fn().mockResolvedValue([]),
        findOne: jest.fn().mockResolvedValue(null),
      })
      .overrideProvider(getRepositoryToken(RolEntity))
      .useValue({ createQueryBuilder: jest.fn().mockReturnValue(rolesQuery) })
      .overrideProvider(getRepositoryToken(UsuarioEntity))
      .useValue(usuariosRepository)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    jwtService = app.get(JwtService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    rolesQuery.getOne.mockReset().mockResolvedValue(null);
    usuariosQuery.getOne.mockReset().mockResolvedValue(null);
    usuariosRepository.findOne.mockResolvedValue({
      ...usuario,
      password: 'hash-no-publico',
      otpCode: '123456',
      otpExpiresAt: new Date(Date.now() + 60_000),
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  it('sirve Swagger UI en /api/docs', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/docs')
      .expect(200);
    expect(response.text).toContain('Swagger UI');
  });

  it('publica las rutas, DTOs y autenticación JWT en OpenAPI', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);
    const document = response.body as {
      paths: Record<string, { get?: { security: object[] } }>;
      components: {
        schemas: Record<string, object>;
        securitySchemes: Record<string, object>;
      };
    };
    expect(Object.keys(document.paths)).toEqual(
      expect.arrayContaining([
        '/api/categorias',
        '/api/productos',
        '/api/roles',
        '/api/auth/register',
        '/api/auth/login',
        '/api/auth/login-otp',
        '/api/auth/solicitar-otp',
        '/api/auth/perfil',
      ]),
    );
    expect(document.components.schemas).toHaveProperty('CreateProductoDto');
    expect(document.components.securitySchemes.bearer).toMatchObject({
      type: 'http',
      scheme: 'bearer',
    });
    expect(document.paths['/api/auth/perfil'].get?.security).toEqual([
      { bearer: [] },
    ]);
  });

  it.each(['categorias', 'productos', 'roles'])(
    'lista %s con el prefijo /api',
    async (resource) => {
      await request(app.getHttpServer())
        .get(`/api/${resource}`)
        .expect(200)
        .expect([]);
    },
  );

  it.each(['categorias', 'productos', 'roles'])(
    'responde 404 cuando falta un recurso de %s',
    async (resource) => {
      await request(app.getHttpServer())
        .get(`/api/${resource}/999`)
        .expect(404);
    },
  );

  it('rechaza IDs no numéricos', async () => {
    await request(app.getHttpServer()).get('/api/productos/abc').expect(400);
  });

  it('rechaza datos de registro inválidos y propiedades no permitidas', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ nombre: 'Ana', email: 'invalido', password: '123', rolId: 1 })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'ana@example.com', password: 'Secreto123', admin: true })
      .expect(400);
  });

  it('rechaza productos con precio o categoría inválidos', async () => {
    await request(app.getHttpServer())
      .post('/api/productos')
      .send({ nombre: 'Agua', precio: -1, categoriaId: 0 })
      .expect(400);
    await request(app.getHttpServer())
      .patch('/api/productos/1')
      .send({ precio: null })
      .expect(400);
  });

  it.each([undefined, 'Bearer token-invalido'])(
    'protege el perfil ante credenciales inválidas: %s',
    async (authorization) => {
      const call = request(app.getHttpServer()).get('/api/auth/perfil');
      if (authorization) call.set('Authorization', authorization);
      await call.expect(401);
    },
  );

  it('acepta un JWT firmado y devuelve el perfil sin credenciales internas', async () => {
    const token = await jwtService.signAsync({ sub: usuario.id });
    const response = await request(app.getHttpServer())
      .get('/api/auth/perfil')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(response.body).toMatchObject({ usuario });
    expect(response.body as object).not.toHaveProperty('usuario.password');
    expect(response.body as object).not.toHaveProperty('usuario.otpCode');
    expect(response.body as object).not.toHaveProperty('usuario.otpExpiresAt');
  });

  it('rechaza un JWT expirado', async () => {
    const token = await jwtService.signAsync(
      { sub: usuario.id },
      { expiresIn: -1 },
    );
    await request(app.getHttpServer())
      .get('/api/auth/perfil')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  it('rechaza el JWT de un usuario inactivo', async () => {
    usuariosRepository.findOne.mockResolvedValue({ ...usuario, activo: false });
    const token = await jwtService.signAsync({ sub: usuario.id });
    await request(app.getHttpServer())
      .get('/api/auth/perfil')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  it('rechaza el JWT de un usuario que ya no existe', async () => {
    usuariosRepository.findOne.mockResolvedValue(null);
    const token = await jwtService.signAsync({ sub: usuario.id });
    await request(app.getHttpServer())
      .get('/api/auth/perfil')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  it('permite registrarse, iniciar sesión y usar el JWT para consultar el perfil', async () => {
    rolesQuery.getOne.mockResolvedValueOnce(usuario.rol);
    const register = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        nombre: usuario.nombre,
        email: usuario.email,
        password: 'Secreto123',
        rolId: usuario.rolId,
      })
      .expect(201);
    expect(register.body as object).not.toHaveProperty('user.password');

    const guardado = (await usuariosRepository.save.mock.results[0]
      .value) as Partial<UsuarioEntity>;
    usuariosQuery.getOne.mockResolvedValue(guardado);
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: usuario.email, password: 'Secreto123' })
      .expect(200);
    const { access_token: token } = login.body as { access_token: string };
    const payload = await jwtService.verifyAsync<{
      sub: number;
      email: string;
    }>(token);
    expect(payload).toMatchObject({ sub: usuario.id, email: usuario.email });
    await request(app.getHttpServer())
      .get('/api/auth/perfil')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });

  it('solicita un OTP con correo simulado y permite iniciar sesión con ese código', async () => {
    usuariosQuery.getOne.mockResolvedValue(usuario);
    await request(app.getHttpServer())
      .post('/api/auth/solicitar-otp')
      .send({ email: usuario.email })
      .expect(200);
    expect(transporter.sendMail).toHaveBeenCalledTimes(1);

    const [, otp] = usuariosRepository.update.mock.calls[0] as [
      number,
      { otpCode: string; otpExpiresAt: Date },
    ];
    expect(otp.otpCode).toMatch(/^\d{6}$/);
    usuariosQuery.getOne.mockResolvedValue({ ...usuario, ...otp });
    const login = await request(app.getHttpServer())
      .post('/api/auth/login-otp')
      .send({ email: usuario.email, otpcode: otp.otpCode })
      .expect(200);
    const { access_token: token } = login.body as { access_token: string };
    await expect(
      jwtService.verifyAsync<{ sub: number }>(token),
    ).resolves.toMatchObject({ sub: usuario.id });
    expect(usuariosRepository.update).toHaveBeenLastCalledWith(
      { id: usuario.id, ...otp },
      { otpCode: null, otpExpiresAt: null },
    );
  });
});

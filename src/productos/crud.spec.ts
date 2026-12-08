import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import type { App } from 'supertest/types';
import { CategoriasController } from '../categorias/categorias.controller';
import { CategoriasService } from '../categorias/categorias.service';
import { Categoria } from '../categorias/entities/categoria.entity';
import { RolController } from '../rol/rol.controller';
import { RolService } from '../rol/rol.service';
import { RolEntity } from '../rol/entities/rol.entity';
import { ProductosController } from './productos.controller';
import { ProductosService } from './productos.service';
import { Producto } from './entities/producto.entity';

type Row = { id: number; nombre: string; [key: string]: unknown };

// In-memory repository boundary: exercise controllers, validation and services
// without modifying the configured MySQL database.
function memoryRepository() {
  const rows = new Map<number, Row>();
  let nextId = 1;
  return {
    create: (data: Partial<Row>) => ({ ...data }),
    save: (data: Partial<Row>) => {
      const row = { ...data, id: data.id ?? nextId++ } as Row;
      rows.set(row.id, row);
      return Promise.resolve(row);
    },
    find: () => Promise.resolve([...rows.values()]),
    findOne: ({ where }: { where: Partial<Row> }) =>
      Promise.resolve(
        [...rows.values()].find((row) =>
          Object.entries(where).every(([key, value]) => row[key] === value),
        ) ?? null,
      ),
    merge: (row: Row, data: Partial<Row>) => Object.assign(row, data),
    remove: (row: Row) => {
      rows.delete(row.id);
      return Promise.resolve(row);
    },
    createQueryBuilder: () => {
      let params: { id?: number; nombre?: string } = {};
      let excludedId: number | undefined;
      const builder = {
        where: (_condition: string, values: typeof params) => {
          params = values;
          return builder;
        },
        andWhere: (_condition: string, values: { id: number }) => {
          excludedId = values.id;
          return builder;
        },
        orderBy: () => builder,
        getOne: () =>
          Promise.resolve(
            [...rows.values()].find(
              (row) =>
                Object.entries(params).every(
                  ([key, value]) => row[key] === value,
                ) && row.id !== excludedId,
            ) ?? null,
          ),
        getMany: () => Promise.resolve([...rows.values()]),
      };
      return builder;
    },
  };
}

describe('CRUD HTTP with isolated repositories', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      controllers: [CategoriasController, ProductosController, RolController],
      providers: [
        CategoriasService,
        ProductosService,
        RolService,
        {
          provide: getRepositoryToken(Categoria),
          useValue: memoryRepository(),
        },
        { provide: getRepositoryToken(Producto), useValue: memoryRepository() },
        {
          provide: getRepositoryToken(RolEntity),
          useValue: memoryRepository(),
        },
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it.each(['categorias', 'roles'])(
    '%s supports creation, listing, updates, duplicates and removal',
    async (resource) => {
      const server = app.getHttpServer();
      const path = `/api/${resource}`;
      await request(server).post(path).send({ nombre: 'Original' }).expect(201);
      await request(server).post(path).send({ nombre: 'Original' }).expect(409);
      await request(server)
        .post(path)
        .send({ nombre: 'Otro nombre' })
        .expect(201);
      await request(server)
        .get(path)
        .expect(200)
        .expect([
          { nombre: 'Original', id: 1 },
          { nombre: 'Otro nombre', id: 2 },
        ]);
      await request(server)
        .patch(`${path}/1`)
        .send({ nombre: 'Otro nombre' })
        .expect(409);
      await request(server)
        .patch(`${path}/1`)
        .send({ nombre: 'Original', descripcion: 'Actualizada' })
        .expect(200);
      await request(server)
        .get(`${path}/1`)
        .expect(200)
        .expect({ nombre: 'Original', descripcion: 'Actualizada', id: 1 });
      await request(server).delete(`${path}/1`).expect(200);
      await request(server).get(`${path}/1`).expect(404);
      await request(server)
        .patch(`${path}/1`)
        .send({ nombre: 'Otro' })
        .expect(404);
      await request(server).delete(`${path}/1`).expect(404);
    },
  );

  it('products require an existing category and preserve it on partial updates', async () => {
    const server = app.getHttpServer();
    const product = { nombre: 'Agua', precio: 1.5, stock: 4, categoriaId: 1 };
    await request(server).post('/api/productos').send(product).expect(404);
    await request(server)
      .post('/api/categorias')
      .send({ nombre: 'Bebidas' })
      .expect(201);
    await request(server)
      .post('/api/categorias')
      .send({ nombre: 'Alimentos' })
      .expect(201);
    await request(server).post('/api/productos').send(product).expect(201);
    await request(server)
      .get('/api/productos')
      .expect(200)
      .expect([
        {
          id: 1,
          nombre: 'Agua',
          precio: 1.5,
          stock: 4,
          categoria: { nombre: 'Bebidas', id: 1 },
        },
      ]);
    await request(server)
      .patch('/api/productos/1')
      .send({ stock: 0 })
      .expect(200);
    await request(server)
      .get('/api/productos/1')
      .expect(200)
      .expect({
        id: 1,
        nombre: 'Agua',
        precio: 1.5,
        stock: 0,
        categoria: { nombre: 'Bebidas', id: 1 },
      });
    await request(server)
      .patch('/api/productos/1')
      .send({ categoriaId: 99 })
      .expect(404);
    await request(server)
      .patch('/api/productos/1')
      .send({ categoriaId: 2 })
      .expect(200);
    await request(server)
      .get('/api/productos/1')
      .expect(200)
      .expect({
        id: 1,
        nombre: 'Agua',
        precio: 1.5,
        stock: 0,
        categoria: { nombre: 'Alimentos', id: 2 },
      });
    await request(server).delete('/api/productos/1').expect(200);
    await request(server).get('/api/productos/1').expect(404);
    await request(server)
      .patch('/api/productos/1')
      .send({ stock: 2 })
      .expect(404);
    await request(server).delete('/api/productos/1').expect(404);
  });

  it.each(['categorias', 'roles', 'productos'])(
    '%s rejects non-integer IDs and unknown input fields',
    async (resource) => {
      const path = `/api/${resource}`;
      await request(app.getHttpServer()).get(`${path}/abc`).expect(400);
      await request(app.getHttpServer())
        .post(path)
        .send({ nombre: 'Prueba', extra: true })
        .expect(400);
      await request(app.getHttpServer())
        .patch(`${path}/1`)
        .send({ nombre: null })
        .expect(400);
    },
  );

  it.each([
    ['categorias', { nombre: 'a'.repeat(101) }],
    ['roles', { nombre: 'a'.repeat(51) }],
    ['roles', { nombre: 'Rol', descripcion: 'a'.repeat(256) }],
    ['productos', { nombre: 'a'.repeat(151), precio: 1, categoriaId: 1 }],
    ['productos', { nombre: 'Agua', precio: 100000000, categoriaId: 1 }],
    ['productos', { nombre: 'Agua', precio: 1.234, categoriaId: 1 }],
    ['productos', { nombre: 'Agua', precio: 0, categoriaId: 1 }],
    ['productos', { nombre: 'Agua', precio: 1, categoriaId: 0 }],
    ['productos', { nombre: 'Agua', precio: 1, categoriaId: 1, stock: -1 }],
    ['productos', { nombre: 'Agua', precio: 1, categoriaId: 1, stock: 1.5 }],
    [
      'productos',
      { nombre: 'Agua', precio: 1, categoriaId: 1, stock: 2147483648 },
    ],
    ['productos', { nombre: 'Agua', precio: 1, categoriaId: 1, stock: null }],
  ])(
    'POST %s rejects values incompatible with its database schema: %j',
    async (resource, body) => {
      await request(app.getHttpServer())
        .post(`/api/${resource}`)
        .send(body)
        .expect(400);
    },
  );

  it.each([
    { precio: null },
    { categoriaId: null },
    { categoriaId: 0 },
    { stock: null },
  ])('PATCH products rejects invalid values: %j', async (body) => {
    await request(app.getHttpServer())
      .patch('/api/productos/1')
      .send(body)
      .expect(400);
  });
});

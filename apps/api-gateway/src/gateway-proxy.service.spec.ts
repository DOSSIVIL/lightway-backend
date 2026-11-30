import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ApiGatewayModule } from './api-gateway.module.js';
import { GatewayProxyService } from './gateway-proxy.service.js';

describe('GatewayProxyService', () => {
  let app: INestApplication;
  let upstream: Server;
  let originalUsersServiceUrl: string | undefined;

  beforeEach(async () => {
    upstream = createServer(async (incoming, outgoing) => {
      const body: Buffer[] = [];
      for await (const chunk of incoming) {
        body.push(Buffer.from(chunk));
      }

      outgoing.setHeader('content-type', 'application/json');
      outgoing.end(
        JSON.stringify({
          method: incoming.method,
          url: incoming.url,
          authorization: incoming.headers.authorization,
          body: Buffer.concat(body).toString(),
        }),
      );
    });
    await new Promise<void>((resolve) => {
      upstream.listen(0, '127.0.0.1', resolve);
    });

    originalUsersServiceUrl = process.env.USERS_SERVICE_URL;
    const address = upstream.address() as AddressInfo;
    process.env.USERS_SERVICE_URL = `http://127.0.0.1:${address.port}`;

    const moduleRef = await Test.createTestingModule({
      imports: [ApiGatewayModule],
    }).compile();

    app = moduleRef.createNestApplication({ bodyParser: false });
    app.use(app.get(GatewayProxyService).handle);
    await app.listen(0);
  });

  afterEach(async () => {
    await app.close();
    await new Promise<void>((resolve, reject) => {
      upstream.close((error) => (error ? reject(error) : resolve()));
    });

    if (originalUsersServiceUrl === undefined) {
      delete process.env.USERS_SERVICE_URL;
    } else {
      process.env.USERS_SERVICE_URL = originalUsersServiceUrl;
    }
  });

  it('forwards the path, query, method, body, and authorization header', async () => {
    await request(app.getHttpServer())
      .post('/auth/register?source=mobile')
      .set('authorization', 'Bearer test-token')
      .send({ name: 'Test User' })
      .expect(200)
      .expect({
        method: 'POST',
        url: '/auth/register?source=mobile',
        authorization: 'Bearer test-token',
        body: JSON.stringify({ name: 'Test User' }),
      });
  });

  it('forwards email endpoints to the users service', async () => {
    await request(app.getHttpServer())
      .post('/mail/welcome')
      .send({ userId: 'a0f86b3f-d6a8-4fe9-9f31-cf590f22c7de' })
      .expect(200)
      .expect({
        method: 'POST',
        url: '/mail/welcome',
        body: JSON.stringify({
          userId: 'a0f86b3f-d6a8-4fe9-9f31-cf590f22c7de',
        }),
      });
  });

  it('forwards the permissions endpoint to the users service', async () => {
    await request(app.getHttpServer())
      .get('/permissions')
      .expect(200)
      .expect({
        method: 'GET',
        url: '/permissions',
        body: '',
      });
  });

  it('keeps the gateway health endpoint local', async () => {
    await request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect({ status: 'ok', service: 'api-gateway' });
  });
});

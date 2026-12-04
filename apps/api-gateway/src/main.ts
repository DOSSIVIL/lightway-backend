import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { ApiGatewayModule } from './api-gateway.module.js';
import { GatewayProxyService } from './gateway-proxy.service.js';

async function bootstrap() {
  const app = await NestFactory.create(ApiGatewayModule, {
    bodyParser: false,
  });

  const allowedOrigins = (
    process.env.CORS_ALLOWED_ORIGINS ??
    process.env.FRONTEND_URL ??
    'http://localhost:4200'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: allowedOrigins,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  });
  app.use(app.get(GatewayProxyService).handle);
  await app.listen(process.env.PORT ?? 3000);
}

await bootstrap();

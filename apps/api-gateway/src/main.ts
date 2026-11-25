import { NestFactory } from '@nestjs/core';
import { ApiGatewayModule } from './api-gateway.module.js';
import { GatewayProxyService } from './gateway-proxy.service.js';

async function bootstrap() {
  const app = await NestFactory.create(ApiGatewayModule, {
    bodyParser: false,
  });

  app.use(app.get(GatewayProxyService).handle);
  await app.listen(process.env.PORT ?? 3000);
}

await bootstrap();

import { Module } from '@nestjs/common';
import { GatewayHealthController } from './gateway-health.controller.js';
import { GatewayProxyService } from './gateway-proxy.service.js';

@Module({
  controllers: [GatewayHealthController],
  providers: [GatewayProxyService],
})
export class ApiGatewayModule {}

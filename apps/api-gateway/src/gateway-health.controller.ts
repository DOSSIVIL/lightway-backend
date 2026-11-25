import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class GatewayHealthController {
  @Get()
  getHealth(): { status: string; service: string } {
    return { status: 'ok', service: 'api-gateway' };
  }
}

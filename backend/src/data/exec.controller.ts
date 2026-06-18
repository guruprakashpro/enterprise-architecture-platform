import { Body, Controller, Headers, Param, Post, UseGuards } from '@nestjs/common';
import { RequireCapability, RolesGuard } from '../auth/roles';
import { DataGatewayService } from './data-gateway.service';

@Controller('api/exec')
@UseGuards(RolesGuard)
export class ExecController {
  constructor(private readonly gateway: DataGatewayService) {}

  @Post(':sourceId')
  @RequireCapability('execute')
  exec(@Param('sourceId') sourceId: string, @Body() args: Record<string, unknown>, @Headers('x-role') role = 'system') {
    return this.gateway.exec(sourceId, args ?? {}, role);
  }
}

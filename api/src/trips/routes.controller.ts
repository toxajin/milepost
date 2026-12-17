import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Headers,
  HttpCode,
  Post,
} from '@nestjs/common';
import { RoutesService } from './routes.service.js';

// Private laptop only. Cross-origin scripts cannot set this custom header without preflight.
// Match the browser's exact loopback origin. Do not trust forwarded host headers.
@Controller('api/routes')
export class RoutesController {
  constructor(private readonly routes: RoutesService) {}
  @Get('status')
  @Header('Cache-Control', 'no-store')
  status() {
    return this.routes.available();
  }
  @Post('compare')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  compare(
    @Headers('origin') origin: string,
    @Headers('x-milepost-check') check: string,
    @Body() body: unknown,
  ) {
    if (!['http://localhost:3000', 'http://127.0.0.1:3000'].includes(origin) || check !== 'route')
      throw new ForbiddenException();
    return this.routes.compare(body);
  }
}

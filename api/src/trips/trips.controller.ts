import { Body, Controller, Get, HttpCode, Param, Post, BadRequestException } from '@nestjs/common';
import { TripsService } from './trips.service.js';
import { callTool } from '../mcp/client.js';

@Controller('api')
export class TripsController {
  constructor(private readonly tripsService: TripsService) {}
  @Get('dashboard')
  dashboard() {
    return this.tripsService.dashboard();
  }
  @Post('trips/:id')
  @HttpCode(200)
  decide(@Param('id') id: string, @Body() body: unknown) {
    return this.tripsService.decide(id, body);
  }
  @Post('jobs/:type')
  @HttpCode(202)
  submit(@Param('type') type: string, @Body() body: unknown) {
    return this.tripsService.enqueue(type, body);
  }
  @Get('jobs/:id')
  status(@Param('id') id: string) {
    return this.tripsService.status(id);
  }
  @Post('tools/:tool')
  @HttpCode(200)
  run(@Param('tool') tool: string, @Body('id') id?: string) {
    if (!['review_summary', 'list_exceptions', 'explain_trip'].includes(tool))
      throw new BadRequestException('Unknown tool');
    if (tool === 'explain_trip' && (typeof id !== 'string' || !/^TR-\d{4,8}$/.test(id)))
      throw new BadRequestException('Choose a trip');
    return callTool(tool, tool === 'explain_trip' ? id : undefined);
  }
}

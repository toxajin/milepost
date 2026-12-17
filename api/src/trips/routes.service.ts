import { BadRequestException, Injectable, HttpException } from '@nestjs/common';
import { z } from 'zod';
import { isItinerary, isAddressPair } from '../demo/routes.js';
import { RouteProvider } from '../demo/route-provider.js';

const body = z.object({ route: z.string() }).strict();

@Injectable()
export class RoutesService {
  private readonly provider = new RouteProvider();
  available() {
    return { available: this.provider.available };
  }
  async compare(input: unknown) {
    const parsed = body.safeParse(input);
    const route = isAddressPair(input)
      ? input
      : parsed.success && isItinerary(parsed.data.route)
        ? parsed.data.route
        : null;
    if (!route) throw new BadRequestException('Enter two different street addresses.');
    const result = await this.provider.compare(route);
    if (result.status === 'limit') throw new HttpException('Route check limit reached.', 429);
    return result;
  }
}

import {
  Controller,
  Get,
  Headers,
  NotFoundException,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Response } from 'express';

import { MetricsService } from './metrics.service';

@Controller({
  path: 'metrics',
  version: '',
})
export class MetricsController {
  constructor(
    private readonly metricsService: MetricsService,
    private readonly config: ConfigService,
  ) {}

  @Get()
  async getMetrics(
    @Headers('authorization') authorization: string | undefined,
    @Res() response: Response,
  ) {
    const configured = this.config.get<string>('METRICS_SCRAPE_TOKEN');
    const digest = (value: string) =>
      createHash('sha256').update(value).digest();
    if (
      !configured ||
      !authorization ||
      !timingSafeEqual(digest(authorization), digest(`Bearer ${configured}`))
    ) {
      throw new NotFoundException();
    }
    response
      .set('Cache-Control', 'no-store')
      .set('Content-Type', this.metricsService.getContentType());
    response.send(await this.metricsService.getMetrics());
  }
}

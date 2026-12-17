import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { IsIn } from 'class-validator';
import type { Request } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { BillingService } from './billing.service';
import { StripeGateway, type PaidPlan } from './stripe-gateway';

class CheckoutDto {
  @IsIn(['PRO', 'TEAM'])
  plan!: PaidPlan;
}

@UseGuards(JwtAuthGuard)
@Controller({ path: 'organizations/:organizationId/billing', version: '1' })
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  overview(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
  ) {
    return this.billing.overview(user.sub, organizationId);
  }

  @Post('checkout')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Header('Cache-Control', 'private, no-store')
  checkout(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
    @Body() dto: CheckoutDto,
  ) {
    return this.billing.checkout(user.sub, organizationId, dto.plan);
  }

  @Post('portal')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Header('Cache-Control', 'private, no-store')
  portal(
    @CurrentUser() user: JwtPayload,
    @Param('organizationId') organizationId: string,
  ) {
    return this.billing.portal(user.sub, organizationId);
  }
}

@Controller({ path: 'billing', version: '1' })
export class BillingCatalogController {
  constructor(private readonly stripe: StripeGateway) {}

  @Get('plans')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Header('Cache-Control', 'public, max-age=60')
  pricing() {
    return this.stripe.publicPrices();
  }
}

@Controller({ path: 'billing', version: '1' })
export class BillingWebhookController {
  constructor(private readonly billing: BillingService) {}

  @Post('stripe/webhook')
  @HttpCode(200)
  @SkipThrottle()
  receive(
    @Req() request: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature?: string,
  ) {
    return this.billing.webhook(request.rawBody, signature);
  }
}

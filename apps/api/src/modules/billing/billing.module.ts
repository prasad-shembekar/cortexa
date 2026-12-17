import { Module } from '@nestjs/common';
import {
  BillingController,
  BillingCatalogController,
  BillingWebhookController,
} from './billing.controller';
import { BillingService } from './billing.service';
import { StripeGateway } from './stripe-gateway';
import { AiUsageService } from './ai-usage.service';

@Module({
  controllers: [
    BillingController,
    BillingCatalogController,
    BillingWebhookController,
  ],
  providers: [BillingService, StripeGateway, AiUsageService],
  exports: [StripeGateway, AiUsageService],
})
export class BillingModule {}

import { Module } from '@nestjs/common';
import {
  BillingController,
  BillingWebhookController,
} from './billing.controller';
import { BillingService } from './billing.service';
import { StripeGateway } from './stripe-gateway';
import { AiUsageService } from './ai-usage.service';

@Module({
  controllers: [BillingController, BillingWebhookController],
  providers: [BillingService, StripeGateway, AiUsageService],
  exports: [StripeGateway, AiUsageService],
})
export class BillingModule {}

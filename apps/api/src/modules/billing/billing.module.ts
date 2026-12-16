import { Module } from '@nestjs/common';
import {
  BillingController,
  BillingWebhookController,
} from './billing.controller';
import { BillingService } from './billing.service';
import { StripeGateway } from './stripe-gateway';

@Module({
  controllers: [BillingController, BillingWebhookController],
  providers: [BillingService, StripeGateway],
  exports: [StripeGateway],
})
export class BillingModule {}

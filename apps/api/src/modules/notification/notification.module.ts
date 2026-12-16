import { Module } from '@nestjs/common';

import { NotificationController } from './notification.controller';
import { NotificationService } from './notification.service';
import { BrowserPushController } from './browser-push.controller';
import { BrowserPushService } from './browser-push.service';

@Module({
  controllers: [NotificationController, BrowserPushController],
  providers: [NotificationService, BrowserPushService],
  exports: [NotificationService],
})
export class NotificationModule {}

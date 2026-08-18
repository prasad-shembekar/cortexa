import { Module } from '@nestjs/common';

import { CloudflareR2Service } from './cloudflare-r2.service';
import { STORAGE_SERVICE } from './storage.constants';

@Module({
  providers: [
    CloudflareR2Service,
    {
      provide: STORAGE_SERVICE,
      useExisting: CloudflareR2Service,
    },
  ],
  exports: [STORAGE_SERVICE, CloudflareR2Service],
})
export class StorageModule {}

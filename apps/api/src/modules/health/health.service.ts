import { Injectable } from '@nestjs/common';

@Injectable()
export class HealthService {
  getHealth() {
    return {
      status: 'ok',
      service: 'information-os-api',
      timestamp: new Date().toISOString(),
    };
  }
}

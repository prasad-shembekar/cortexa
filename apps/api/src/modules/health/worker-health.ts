import {
  Injectable,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createServer, type Server, type ServerResponse } from 'node:http';
import { HealthService } from './health.service';

function send(response: ServerResponse, status: number) {
  if (response.writableEnded || response.destroyed) return;
  response.writeHead(status, {
    'Content-Type': 'text/plain',
    'Cache-Control': 'no-store',
  });
  response.end(status === 200 ? 'ok' : 'unavailable');
}

@Injectable()
export class WorkerHealth implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly server: Server;

  constructor(
    private readonly health: HealthService,
    private readonly config: ConfigService,
  ) {
    this.server = createServer((request, response) => {
      if (request.method !== 'GET') return send(response, 405);
      if (request.url === '/live') return send(response, 200);
      if (request.url !== '/ready') return send(response, 404);
      const deadline = setTimeout(() => send(response, 503), 3_000);
      void this.health
        .getReadiness()
        .then(
          () => send(response, 200),
          () => send(response, 503),
        )
        .finally(() => clearTimeout(deadline));
    });
  }

  onApplicationBootstrap() {
    return new Promise<void>((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(
        this.config.get<number>('WORKER_HEALTH_PORT', 3002),
        '127.0.0.1',
        () => {
          this.server.off('error', reject);
          resolve();
        },
      );
    });
  }

  onModuleDestroy() {
    return new Promise<void>((resolve) => {
      this.server.close(() => resolve());
      this.server.closeAllConnections();
    });
  }
}

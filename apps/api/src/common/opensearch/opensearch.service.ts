import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from '@opensearch-project/opensearch';

@Injectable()
export class OpenSearchService implements OnModuleDestroy {
  private readonly client: Client;

  constructor(private readonly configService: ConfigService) {
    const node = this.configService.get<string>(
      'OPENSEARCH_NODE',
      'http://localhost:9200',
    );

    const username = this.configService.get<string>('OPENSEARCH_USERNAME');
    const password = this.configService.get<string>('OPENSEARCH_PASSWORD');

    this.client = new Client({
      node,
      ...(username && password
        ? {
            auth: {
              username,
              password,
            },
          }
        : {}),
    });
  }

  getClient(): Client {
    return this.client;
  }

  async ping(): Promise<boolean> {
    try {
      await this.client.ping();
      return true;
    } catch {
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.close();
  }
}

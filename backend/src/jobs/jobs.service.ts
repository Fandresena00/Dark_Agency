import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PgBoss } from 'pg-boss';

@Injectable()
export class JobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobsService.name);
  private boss?: PgBoss;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    const connectionString = this.config.get<string>('DATABASE_URL');
    if (!connectionString) {
      this.logger.warn(
        'pg-boss is disabled because DATABASE_URL is not configured.',
      );
      return;
    }
    this.boss = new PgBoss({ connectionString });
    this.boss.on('error', (error) => this.logger.error('pg-boss error', error));
    await this.boss.start();
    this.logger.log('pg-boss started.');
  }

  async registerWorker<T extends object>(
    queue: string,
    handler: (data: T) => Promise<void>,
  ) {
    if (!this.boss) return;
    await this.boss.createQueue(queue);
    await this.boss.work<T>(queue, async (jobs) => {
      await Promise.all(jobs.map((job) => handler(job.data)));
    });
  }

  async schedule<T extends object>(queue: string, cron: string, data: T) {
    if (!this.boss) return;
    await this.boss.schedule(queue, cron, data);
  }

  async enqueue<T extends object>(queue: string, data: T) {
    if (!this.boss) {
      throw new ServiceUnavailableException(
        'La file de tâches est indisponible.',
      );
    }
    await this.boss.createQueue(queue);
    return this.boss.send(queue, data, { retryLimit: 5, retryBackoff: true });
  }

  async onModuleDestroy() {
    await this.boss?.stop({ graceful: true, timeout: 30_000 });
  }
}

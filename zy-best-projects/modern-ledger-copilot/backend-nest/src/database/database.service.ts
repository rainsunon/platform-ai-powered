import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createDataSource, initSchemaAndSeed } from './schema-init';

/** Runs schema.sql + demo seeding during Nest application bootstrap. */
@Injectable()
export class DatabaseService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DatabaseService.name);

  constructor(private readonly dataSource: DataSource) {}

  async onApplicationBootstrap(): Promise<void> {
    await initSchemaAndSeed(this.dataSource);
    this.logger.log('Database schema verified and demo data ensured.');
  }
}

export { createDataSource };

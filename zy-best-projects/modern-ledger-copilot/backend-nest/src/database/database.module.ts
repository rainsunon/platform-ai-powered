import { Global, Module } from '@nestjs/common';
import { DatabaseService, createDataSource } from './database.service';
import { DataSource } from 'typeorm';

@Global()
@Module({
  providers: [
    {
      provide: DataSource,
      useFactory: createDataSource,
    },
    DatabaseService,
  ],
  exports: [DataSource],
})
export class DatabaseModule {}

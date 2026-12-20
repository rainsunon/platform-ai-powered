import { readFileSync, existsSync } from 'fs';
import { DataSource, EntityManager, Logger } from 'typeorm';
import { resolve } from 'path';
import { ALL_ENTITIES } from '../entities';
import { seedDatabase } from './seed';

let cachedDataSource: DataSource | null = null;

function resolveSchemaPath(): string {
  const candidates = [
    resolve(process.cwd(), 'schema.sql'),
    resolve(__dirname, '../../schema.sql'),
    resolve(__dirname, '../../../schema.sql'),
    resolve(__dirname, '../../../../schema.sql'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return candidates[0];
}

export async function createDataSource(): Promise<DataSource> {
  if (cachedDataSource?.isInitialized) return cachedDataSource;
  const dataSource = new DataSource({
    type: 'pg',
    host: process.env.DB_HOST ?? 'localhost',
    port: parseInt(process.env.DB_PORT ?? '5433', 10),
    username: process.env.DB_USER ?? 'postgres',
    password: process.env.DB_PASSWORD ?? 'postgres',
    database: process.env.DB_NAME ?? 'modern_ledger',
    entities: ALL_ENTITIES,
    synchronize: false,
    logger: new Logger(['TypeORM']),
  });
  cachedDataSource = await dataSource.initialize();
  return cachedDataSource;
}

/** Executes the shared schema.sql DDL, then seeds demo data idempotently. */
export async function initSchemaAndSeed(dataSource: DataSource): Promise<void> {
  const ddl = readFileSync(resolveSchemaPath(), 'utf8');
  const statements = ddl
    .split(';')
    .map((statement) => statement.trim())
    .filter(Boolean);
  for (const statement of statements) {
    await dataSource.query(statement);
  }

  await dataSource.transaction(async (manager: EntityManager) =>
    seedDatabase(manager),
  );
}

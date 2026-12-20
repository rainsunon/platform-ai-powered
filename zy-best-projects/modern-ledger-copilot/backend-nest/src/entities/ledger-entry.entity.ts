import { Column, Entity } from 'typeorm';

export enum EntryType {
  DEBIT = 'DEBIT',
  CREDIT = 'CREDIT',
}

export enum AccountCategory {
  ASSETS = 'ASSETS',
  LIABILITIES = 'LIABILITIES',
  EQUITY = 'EQUITY',
  REVENUE = 'REVENUE',
  EXPENSE = 'EXPENSE',
}

export enum TransactionStatus {
  CLEARED = 'CLEARED',
  PENDING = 'PENDING',
  DISPUTED = 'DISPUTED',
  RECONCILED = 'RECONCILED',
  DRAFT = 'DRAFT',
}

@Entity('ledger_entries')
export class LedgerEntryEntity {
  @Column({ type: 'uuid', primary: true })
  id: string;

  @Column({ name: 'entry_number', type: 'varchar', length: 64 })
  entryNumber: string;

  @Column({ name: 'account_number', type: 'varchar', length: 32 })
  accountNumber: string;

  @Column({ name: 'account_name', type: 'varchar', length: 255 })
  accountName: string;

  @Column({ name: 'account_category', type: 'varchar', length: 32 })
  accountCategory: string;

  @Column({ type: 'varchar', length: 500 })
  description: string;

  @Column({ name: 'entry_type', type: 'varchar', length: 16 })
  entryType: string;

  @Column({ type: 'numeric', precision: 18, scale: 2 })
  amount: string;

  @Column({ type: 'varchar', length: 3 })
  currency: string;

  @Column({ type: 'varchar', length: 32 })
  status: string;

  @Column({ name: 'client_id', type: 'uuid', nullable: true })
  clientId: string | null;

  @Column({ name: 'client_name', type: 'varchar', length: 255, nullable: true })
  clientName: string | null;

  @Column({ name: 'timestamp', type: 'timestamptz', default: () => 'now()' })
  timestamp: Date;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  metadata: Record<string, unknown>;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt: Date;
}

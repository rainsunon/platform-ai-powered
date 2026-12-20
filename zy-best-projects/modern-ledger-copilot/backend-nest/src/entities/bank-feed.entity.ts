import { Column, Entity } from 'typeorm';

export enum FeedStatus {
  MATCHED = 'MATCHED',
  UNMATCHED = 'UNMATCHED',
  DISCREPANCY = 'DISCREPANCY',
  AUTO_RESOLVED = 'AUTO_RESOLVED',
}

@Entity('bank_feed')
export class BankFeedEntity {
  @Column({ type: 'uuid', primary: true })
  id: string;

  @Column({ name: 'feed_id', type: 'varchar', length: 64 })
  feedId: string;

  @Column({ name: 'posted_date', type: 'date', nullable: true })
  postedDate: string | null;

  @Column({ type: 'varchar', length: 500 })
  description: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  vendor: string | null;

  @Column({ name: 'raw_payer_payee', type: 'varchar', length: 500, nullable: true })
  rawPayerPayee: string | null;

  @Column({ type: 'numeric', precision: 18, scale: 2 })
  amount: string;

  @Column({ type: 'varchar', length: 3 })
  currency: string;

  @Column({ type: 'varchar', length: 16, nullable: true })
  type: string | null;

  @Column({ type: 'varchar', length: 32 })
  status: string;

  @Column({ name: 'matched_ledger_id', type: 'uuid', nullable: true })
  matchedLedgerId: string | null;

  @Column({ name: 'ai_confidence_score', type: 'numeric', precision: 6, scale: 4, nullable: true })
  aiConfidenceScore: string | null;

  @Column({ name: 'ai_suggested_category', type: 'varchar', length: 255, nullable: true })
  aiSuggestedCategory: string | null;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  metadata: Record<string, unknown>;

  @Column({ name: 'raw_payload', type: 'jsonb', nullable: true })
  rawPayload: Record<string, unknown> | null;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt: Date;
}

import { Column, Entity } from 'typeorm';

@Entity('ai_insights')
export class AiInsightEntity {
  @Column({ type: 'uuid', primary: true })
  id: string;

  @Column({ type: 'varchar', length: 32 })
  type: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ name: 'impact_amount', type: 'numeric', precision: 18, scale: 2, nullable: true })
  impactAmount: string | null;

  @Column({ type: 'numeric', precision: 6, scale: 4 })
  confidence: string;

  @Column({ name: 'action_label', type: 'varchar', length: 255 })
  actionLabel: string;

  @Column({ name: 'action_payload', type: 'jsonb', nullable: true })
  actionPayload: Record<string, unknown> | null;

  @Column({ name: 'is_resolved', type: 'boolean', default: false })
  isResolved: boolean;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt: Date;
}

import { Column, Entity } from 'typeorm';

@Entity('portfolio_items')
export class PortfolioItemEntity {
  @Column({ type: 'uuid', primary: true })
  id: string;

  @Column({ name: 'client_id', type: 'uuid' })
  clientId: string;

  @Column({ name: 'client_name', type: 'varchar', length: 255 })
  clientName: string;

  @Column({ name: 'asset_name', type: 'varchar', length: 255 })
  assetName: string;

  @Column({ type: 'varchar', length: 32 })
  ticker: string;

  @Column({ name: 'asset_class', type: 'varchar', length: 32 })
  assetClass: string;

  @Column({ name: 'allocation_amount', type: 'numeric', precision: 20, scale: 2 })
  allocationAmount: string;

  @Column({ name: 'target_percentage', type: 'numeric', precision: 6, scale: 2 })
  targetPercentage: string;

  @Column({ name: 'current_percentage', type: 'numeric', precision: 6, scale: 2 })
  currentPercentage: string;

  @Column({ type: 'varchar', length: 32 })
  status: string;

  @Column({ name: 'last_rebalanced', type: 'date', nullable: true })
  lastRebalanced: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  metadata: Record<string, unknown>;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt: Date;
}

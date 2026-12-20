import { Column, Entity } from 'typeorm';

@Entity('alert_rules')
export class AlertRuleEntity {
  @Column({ type: 'uuid', primary: true })
  id: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'varchar', length: 64 })
  metric: string;

  @Column({ name: 'threshold_value', type: 'numeric', precision: 18, scale: 2 })
  thresholdValue: string;

  @Column({ type: 'varchar', length: 64 })
  unit: string;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ type: 'varchar', length: 16 })
  severity: string;

  @Column({ name: 'notification_channels', type: 'jsonb', default: () => "'[]'::jsonb" })
  notificationChannels: string[];

  @Column({ name: 'last_triggered', type: 'timestamptz', nullable: true })
  lastTriggered: Date | null;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt: Date;
}

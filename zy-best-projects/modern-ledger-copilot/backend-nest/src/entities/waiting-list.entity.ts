import { Column, Entity } from 'typeorm';

@Entity('waiting_list')
export class WaitingListEntity {
  @Column({ type: 'uuid', primary: true })
  id: string;

  @Column({ name: 'client_name', type: 'varchar', length: 255 })
  clientName: string;

  @Column({ name: 'contact_email', type: 'varchar', length: 255 })
  contactEmail: string;

  @Column({ name: 'entity_type', type: 'varchar', length: 255 })
  entityType: string;

  @Column({ name: 'requested_allocation', type: 'numeric', precision: 20, scale: 2, default: 0 })
  requestedAllocation: string;

  @Column({ type: 'varchar', length: 16 })
  priority: string;

  @Column({ type: 'varchar', length: 32 })
  status: string;

  @Column({ name: 'submitted_at', type: 'timestamptz', default: () => 'now()' })
  submittedAt: Date;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt: Date;
}

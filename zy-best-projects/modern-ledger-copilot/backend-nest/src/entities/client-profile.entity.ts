import { Column, Entity } from 'typeorm';

@Entity('clients')
export class ClientProfileEntity {
  @Column({ type: 'uuid', primary: true })
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ name: 'contact_email', type: 'varchar', length: 255 })
  contactEmail: string;

  @Column({ type: 'varchar', length: 32 })
  status: string;

  @Column({ name: 'assigned_member_id', type: 'uuid', nullable: true })
  assignedMemberId: string | null;

  @Column({ name: 'assigned_member_name', type: 'varchar', length: 255, nullable: true })
  assignedMemberName: string | null;

  @Column({ type: 'varchar', length: 32 })
  tier: string;

  @Column({ name: 'total_aum', type: 'numeric', precision: 20, scale: 2 })
  totalAum: string;

  @Column({ name: 'kyc_verified', type: 'boolean', default: false })
  kycVerified: boolean;

  @Column({ name: 'joined_date', type: 'date' })
  joinedDate: string;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt: Date;
}

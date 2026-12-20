import { Column, Entity } from 'typeorm';

@Entity('members')
export class MemberProfileEntity {
  @Column({ type: 'uuid', primary: true })
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Column({ name: 'role_title', type: 'varchar', length: 255, nullable: true })
  roleTitle: string | null;

  @Column({ type: 'varchar', length: 32 })
  status: string;

  @Column({ name: 'assigned_clients_count', type: 'int', default: 0 })
  assignedClientsCount: number;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  rights: Record<string, boolean>;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt: Date;
}

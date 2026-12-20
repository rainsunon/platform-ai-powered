import { Column, Entity } from 'typeorm';

export const ROLE_ADMIN = 'ADMIN';
export const ROLE_MEMBER = 'MEMBER';
export const ROLE_CLIENT = 'CLIENT';

@Entity('users')
export class UserEntity {
  @Column({ type: 'uuid', primary: true })
  id: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  username: string;

  @Column({ name: 'password_hash', type: 'varchar', length: 255 })
  passwordHash: string;

  @Column({ name: 'display_name', type: 'varchar', length: 255, nullable: true })
  displayName: string | null;

  /** Comma separated: ADMIN,MEMBER,CLIENT */
  @Column({ type: 'varchar', length: 255 })
  roles: string;

  @Column({ name: 'client_id', type: 'uuid', nullable: true })
  clientId: string | null;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt: Date;

  roleList(): string[] {
    return this.roles
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean);
  }
}

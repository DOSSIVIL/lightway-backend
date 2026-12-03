import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { UserStatus } from '../../../shared/enums/user-status.enum.js';
import { UserRole } from '../roles/entities/user-role.entity.js';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ type: 'varchar', length: 254, unique: true })
  email!: string;

  @Column({ type: 'varchar', length: 2048, nullable: true })
  avatarUrl!: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  mobileConsentVersion!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  mobileConsentAt!: Date | null;

  @Column({ type: 'boolean', default: false })
  mobileProfileCompleted!: boolean;

  @Column({ type: 'varchar', length: 20, nullable: true })
  vehicleType!: string | null;

  @Column({ type: 'varchar', select: false })
  passwordHash!: string;

  @Column({ type: 'varchar', nullable: true, select: false })
  resetPasswordTokenHash!: string | null;

  @Column({ type: 'timestamptz', nullable: true, select: false })
  resetPasswordExpiresAt!: Date | null;

  @Column({ type: 'enum', enum: UserStatus, default: UserStatus.PENDING })
  status!: UserStatus;

  @Column({ type: 'boolean', default: true })
  mustChangePassword!: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  firstLoginAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastLoginAt!: Date | null;

  @Column({ type: 'integer', default: 0 })
  loginCount!: number;

  @Column({ type: 'smallint', default: 0 })
  failedAttempts!: number;

  @Column({ type: 'timestamptz', nullable: true })
  lockedUntil!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;

  @OneToMany(() => UserRole, (userRole) => userRole.user)
  userRoles!: UserRole[];
}

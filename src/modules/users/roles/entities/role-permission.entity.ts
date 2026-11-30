import {
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Permission } from './permission.entity.js';
import { Role } from './role.entity.js';

@Entity('role_permissions')
export class RolePermission {
  @PrimaryColumn('uuid')
  roleId!: string;

  @PrimaryColumn('uuid')
  permissionId!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  grantedAt!: Date;

  @ManyToOne(() => Role, (role) => role.rolePermissions, {
    onDelete: 'CASCADE',
  })
  role!: Relation<Role>;

  @ManyToOne(() => Permission, (permission) => permission.rolePermissions, {
    onDelete: 'CASCADE',
  })
  permission!: Relation<Permission>;
}

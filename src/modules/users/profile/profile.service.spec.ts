import { NotFoundException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserStatus } from '../../../shared/enums/user-status.enum.js';
import { User } from '../entities/user.entity.js';
import { ProfileService } from './profile.service.js';

describe('ProfileService', () => {
  const findOne = vi.fn();
  let service: ProfileService;

  beforeEach(() => {
    findOne.mockReset();
    service = new ProfileService({
      findOne,
    } as unknown as Repository<User>);
  });

  it('returns only public profile fields and non-expired roles', async () => {
    const expiresAt = new Date(Date.now() + 60_000);
    findOne.mockResolvedValue({
      id: 'user-id',
      name: 'Amina Lightway',
      email: 'amina@example.com',
      avatarUrl: 'https://lh3.googleusercontent.com/avatar',
      status: UserStatus.ACTIVE,
      mustChangePassword: false,
      firstLoginAt: null,
      lastLoginAt: new Date('2026-01-01T10:00:00.000Z'),
      loginCount: 3,
      createdAt: new Date('2025-01-01T10:00:00.000Z'),
      passwordHash: 'must-not-be-returned',
      userRoles: [
        {
          expiresAt,
          role: { code: 'ADMIN', label: 'Administrateur', level: 50 },
        },
        {
          expiresAt: new Date(Date.now() - 60_000),
          role: { code: 'OLD', label: 'Ancien rôle', level: 10 },
        },
      ],
    });

    const profile = await service.getCurrentProfile('user-id');

    expect(profile.roles).toEqual([
      {
        code: 'ADMIN',
        label: 'Administrateur',
        level: 50,
        expiresAt,
      },
    ]);
    expect(profile.avatarUrl).toBe('https://lh3.googleusercontent.com/avatar');
    expect(profile).not.toHaveProperty('passwordHash');
    expect(findOne).toHaveBeenCalledWith({
      where: { id: 'user-id' },
      relations: { userRoles: { role: true } },
    });
  });

  it('reports a missing profile instead of returning empty data', async () => {
    findOne.mockResolvedValue(null);

    await expect(service.getCurrentProfile('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

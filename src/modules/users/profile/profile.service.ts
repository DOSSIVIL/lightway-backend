import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity.js';

@Injectable()
export class ProfileService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async getCurrentProfile(userId: string) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: { userRoles: { role: true } },
    });

    if (!user) {
      throw new NotFoundException('User profile not found');
    }

    const now = new Date();
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      avatarUrl: user.avatarUrl ?? null,
      mobileConsentVersion: user.mobileConsentVersion ?? null,
      mobileConsentAt: user.mobileConsentAt ?? null,
      mobileProfileCompleted: user.mobileProfileCompleted,
      vehicleType: user.vehicleType ?? null,
      status: user.status,
      mustChangePassword: user.mustChangePassword,
      firstLoginAt: user.firstLoginAt,
      lastLoginAt: user.lastLoginAt,
      loginCount: user.loginCount,
      createdAt: user.createdAt,
      roles: (user.userRoles ?? [])
        .filter(
          (assignment) =>
            !assignment.expiresAt || assignment.expiresAt > now,
        )
        .map((assignment) => ({
          code: assignment.role.code,
          label: assignment.role.label,
          level: assignment.role.level,
          expiresAt: assignment.expiresAt,
        }))
        .sort((left, right) => right.level - left.level),
    };
  }
}

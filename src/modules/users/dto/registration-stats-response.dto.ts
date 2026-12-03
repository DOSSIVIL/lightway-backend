import { ApiProperty } from '@nestjs/swagger';
import { RegistrationPeriod } from '../../../shared/enums/registration-period.enum.js';

export class RegistrationStatsPointDto {
  @ApiProperty({ example: '2026-12-01' })
  period!: string;

  @ApiProperty({ example: 7 })
  count!: number;
}

export class RegistrationStatsResponseDto {
  @ApiProperty({ enum: RegistrationPeriod })
  period!: RegistrationPeriod;

  @ApiProperty({ type: [RegistrationStatsPointDto] })
  data!: RegistrationStatsPointDto[];
}

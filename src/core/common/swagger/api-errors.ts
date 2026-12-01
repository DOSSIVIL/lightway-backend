import { applyDecorators } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiProperty,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

/** Standard NestJS error body returned by the API. */
export class ApiErrorDto {
  @ApiProperty({ example: 403 })
  statusCode!: number;

  @ApiProperty({
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    example: 'You do not have the required permission',
  })
  message!: string | string[];

  @ApiProperty({ example: 'Forbidden' })
  error!: string;
}

/**
 * Documents a route protected by JWT + PermissionsGuard: the required
 * permission is shown in the description, 401/403 responses are listed.
 */
export const ApiProtected = (permission: string) =>
  applyDecorators(
    ApiUnauthorizedResponse({
      type: ApiErrorDto,
      description: 'Missing, invalid or expired access token.',
    }),
    ApiForbiddenResponse({
      type: ApiErrorDto,
      description: `The authenticated user lacks the \`${permission}\` permission (or must change their password first).`,
    }),
  );

export const ApiValidationError = () =>
  ApiBadRequestResponse({ type: ApiErrorDto, description: 'Invalid request body or parameters.' });

export const ApiNotFound = (what: string) =>
  ApiNotFoundResponse({ type: ApiErrorDto, description: `${what} not found.` });

export const ApiConflict = (why: string) =>
  ApiConflictResponse({ type: ApiErrorDto, description: why });

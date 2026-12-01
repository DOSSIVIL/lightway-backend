export interface AuthenticatedUser {
  id: string;
  email: string;
  mustChangePassword?: boolean;
  /** Role codes carried by the access token (snapshot at issue time). */
  roles?: string[];
  /** Permission codes carried by the access token (snapshot at issue time). */
  permissions?: string[];
}

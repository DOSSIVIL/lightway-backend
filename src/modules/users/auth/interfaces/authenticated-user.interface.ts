export interface AuthenticatedUser {
  id: string;
  email: string;
  mustChangePassword?: boolean;
}

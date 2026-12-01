import { AuthService } from './auth.service.js';

describe('AuthService access token payload', () => {
  const jwtService = { signAsync: vi.fn().mockResolvedValue('signed-token') };
  const rolesService = {
    getUserRoleCodes: vi.fn().mockResolvedValue(['ADMIN']),
    getUserPermissionCodes: vi.fn().mockResolvedValue(['role:read', 'user:read']),
  };
  const authService = Object.assign(
    Object.create(AuthService.prototype) as AuthService,
    { jwtService, rolesService },
  );

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('embeds the user roles and permissions in the JWT', async () => {
    const issue = (authService as unknown as {
      issueAccessToken: (u: { id: string; email: string; mustChangePassword?: boolean }) => Promise<string>;
    }).issueAccessToken.bind(authService);

    await expect(issue({ id: 'u1', email: 'a@b.c' })).resolves.toBe('signed-token');
    expect(rolesService.getUserRoleCodes).toHaveBeenCalledWith('u1');
    expect(rolesService.getUserPermissionCodes).toHaveBeenCalledWith('u1');
    expect(jwtService.signAsync).toHaveBeenCalledWith({
      sub: 'u1',
      email: 'a@b.c',
      mustChangePassword: false,
      roles: ['ADMIN'],
      permissions: ['role:read', 'user:read'],
    });
  });
});

import { JwtStrategy } from './jwt.strategy.js';

describe('JwtStrategy', () => {
  const config = { getOrThrow: () => 'x'.repeat(32) };
  const strategy = new JwtStrategy(config as never);

  it('exposes roles and permissions from the token on request.user', () => {
    expect(
      strategy.validate({
        sub: 'u1', email: 'a@b.c', mustChangePassword: false,
        roles: ['DRIVER'], permissions: ['report:read'],
      }),
    ).toEqual({ id: 'u1', email: 'a@b.c', mustChangePassword: false, roles: ['DRIVER'], permissions: ['report:read'] });
  });

  it('accepts tokens issued before roles were added (empty lists)', () => {
    expect(strategy.validate({ sub: 'u1', email: 'a@b.c', mustChangePassword: true })).toEqual({
      id: 'u1', email: 'a@b.c', mustChangePassword: true, roles: [], permissions: [],
    });
  });
});

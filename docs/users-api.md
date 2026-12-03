# Users, authentication and RBAC API

The users feature follows the project's HMVC layout: controllers handle HTTP,
services implement business rules, and repositories handle TypeORM persistence.
User passwords and reset-token hashes are never returned by the API.

## Run locally

1. Copy `.env.example` to `.env` if needed and configure PostgreSQL.
2. Set `JWT_SECRET` to a random value of at least 32 characters. For example:
   `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`
3. Set `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`. The password
   must be at least 12 characters and no more than 72 UTF-8 bytes. The first
   service startup creates this account with the `SUPER_ADMIN` role.
4. Start the users service with `npm run start:users-service:dev`; optionally
   start the gateway with `npm run start:gateway:dev`.
5. Use `http://localhost:3000` through the gateway or `http://localhost:3001`
   directly. Swagger is at `http://localhost:3001/api/docs`.

The service synchronizes entity tables automatically outside production. See
[`database.md`](./database.md) for PostgreSQL setup. Keep `.env` private.

## Roles

| Code | Level | Intended access |
| ---- | ----: | --------------- |
| `SUPER_ADMIN` | 100 | Full system administration |
| `ADMIN` | 80 | Back-office administration, excluding system roles and user deletion |
| `AUTHORITY` | 60 | Police / Gendarmerie authority workflows |
| `MUNICIPALITY` | 50 | Municipality workflows |
| `MINTP` | 50 | Public works workflows |
| `PARTNER` | 30 | API consumption and statistics |
| `DRIVER` | 10 | Mobile driver workflows |

Roles are stored in `roles`, permissions in `permissions`, and their assignments
in `user_roles` and `role_permissions`. System roles are seeded at startup.
The initial role-permission mappings follow the specification; custom changes
are preserved once a role has permission assignments. `ADMIN` cannot assign
roles at or above its own level; only `SUPER_ADMIN` can manage roles at level 80
or higher.

The roles of an administrator account (`ADMIN` or `SUPER_ADMIN`) can never be
changed through `POST /users/:id/roles` or `DELETE /users/:id/roles/:roleId`
(403), not even by a `SUPER_ADMIN`.

## Postman authentication

1. Send `POST /auth/login` with the bootstrap credentials:

   ```json
   {
     "email": "admin@example.com",
     "password": "replace-with-your-bootstrap-password"
   }
   ```

2. Copy `accessToken` from the response.
3. For protected requests, set the Authorization type to **Bearer Token** and
   paste the token. Access tokens expire after 15 minutes; log in again to
   obtain another token.

## Users

All user routes require a bearer token and the listed permission.

| Method | Path | Permission | Purpose |
| ------ | ---- | ---------- | ------- |
| `GET` | `/users?page=1&limit=10&search=amina&role=DRIVER&status=ACTIVE&connected=true` | `user:read` | Paginated list and optional filters |
| `GET` | `/users/:id` | `user:read` | Read a user |
| `GET` | `/users/:id/connection-status` | `user:read` | Read login and first-connection state |
| `POST` | `/users` | `user:create` | Create a user and assign its initial role |
| `PATCH` | `/users/:id` | `user:update` | Update name, email or password |
| `PATCH` | `/users/:id/status` | `user:update` | Set status to `ACTIVE` or `SUSPENDED` |
| `POST` | `/users/:id/roles` | `user:assign_role` | Assign a role, optionally with expiry |
| `DELETE` | `/users/:id/roles/:roleId` | `user:assign_role` | Revoke a role |
| `DELETE` | `/users/:id` | `user:delete` | Permanently delete the user and its role assignments; returns `204` |

Example `POST /users`:

```json
{
  "name": "Amina Mballa",
  "email": "amina@example.com",
  "password": "TemporaryPass123!",
  "roleCode": "DRIVER"
}
```

New users start as `PENDING` and must change their password. Their first
successful login sets their status to `ACTIVE`. Passwords must be at least
eight characters and no more than 72 UTF-8 bytes. Duplicate email addresses
return `409`; invalid input returns `400`; unknown IDs return `404`.
Changing a password through the admin update route also requires the user to
change it at next login.

The list response contains `data` and `meta` (`page`, `limit`, `total`,
`totalPages`). `connected` accepts the literal query values `true` and `false`.

## Roles and permissions

These endpoints also require a bearer token and the listed permission:

| Method | Path | Permission | Purpose |
| ------ | ---- | ---------- | ------- |
| `GET` | `/roles` | `role:read` | List roles and permission codes |
| `POST` | `/roles` | `role:create` | Create a custom role |
| `PATCH` | `/roles/:id` | `role:update` | Update a custom role |
| `DELETE` | `/roles/:id` | `role:delete` | Delete an unused custom role |
| `POST` | `/roles/:id/permissions` | `permission:assign` | Assign permission codes |
| `DELETE` | `/roles/:id/permissions/:permissionId` | `permission:assign` | Revoke a permission |
| `GET` | `/permissions` | `permission:read` | List available permission codes |

Example `POST /roles` (weight from 10 to 100, permissions created in the same
transaction; except for `SUPER_ADMIN`, the weight must stay below 80 and the
permissions must be ones the creator has):

```json
{
  "code": "ROAD_MAINTENANCE",
  "label": "Road Maintenance Officer",
  "description": "Reports and tracks road maintenance incidents.",
  "level": 20,
  "permissionCodes": ["danger_point:read", "report:read"]
}
```

Example `POST /roles/:id/permissions`:

```json
{
  "permissionCodes": ["danger_point:read", "report:read"]
}
```

## Authentication and email

| Method | Path | Access | Purpose |
| ------ | ---- | ------ | ------- |
| `POST` | `/auth/login` | Public | Sign in and receive a 15-minute JWT |
| `POST` | `/auth/change-password` | Bearer token | Change password and receive a fresh JWT |
| `POST` | `/mail/reset-password` | Public | Request a reset email (does not reveal account existence) |
| `POST` | `/mail/reset-password/confirm` | Public | Consume a one-time reset token |
| `POST` | `/mail/welcome` | `user:create` | Send the account identifier, active roles, temporary password (if supplied), and login link |
| `POST` | `/mail/notification` | `user:update` | Send an administrative notification |

The admin frontend sends this welcome message automatically after creating an
account. Its request includes the new user's ID and the temporary password the
administrator entered. The password is sent only to that user's email address,
is not stored in plaintext by the API, and the account requires a password
change on first login. Email is not an ideal channel for secrets; use a unique
temporary password and ask the user to replace it immediately.

Example request body:

```json
{
  "userId": "00000000-0000-4000-8000-000000000000",
  "temporaryPassword": "TemporaryPass123!"
}
```

The welcome email includes the user's email identifier, active role names,
login link and temporary password. Keep `FRONTEND_URL` set to the URL users
actually use to access the admin application.

For Gmail delivery, enable 2-Step Verification and create a Google **App
password**. Configure:

```dotenv
MAIL_TRANSPORT=smtp
GMAIL_USER=your-address@gmail.com
GMAIL_APP_PASSWORD=your-16-character-app-password
MAIL_FROM=Lightway Cameroon <your-address@gmail.com>
FRONTEND_URL=http://localhost:4200
PASSWORD_RESET_TTL_MINUTES=30
```

`MAIL_TRANSPORT=file` is the development default and writes rendered messages
to `var/mail`. Never commit the Gmail app password.

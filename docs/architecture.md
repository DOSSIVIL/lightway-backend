# Architecture

The backend is organized as a NestJS workspace with independently runnable
applications:

- **API Gateway** (`apps/api-gateway`) is the public HTTP entry point on port
  `3000`. It forwards `/users`, `/auth`, `/profile`, `/roles`, and `/partners`
  and `/mail` requests to the users service, preserving the HTTP method, path,
  query, headers, and request body.
- **Users Service** (the existing NestJS application under `src`) runs on port
  `3001` by default. It owns the user CRUD, email workflows, and the supporting
  PostgreSQL persistence.

## Code organization

The users service uses a feature-module structure with layers inside each
feature, inspired by HMVC:

- `src/modules/users` owns the users feature and composes its submodules.
- `auth`, `profile`, `roles`, and `partners` each own their controller,
  service, and module. Feature-specific DTOs, entities, and strategies live
  alongside the feature that uses them.
- `users` also owns the repository and DTOs for user administration; its
  `mail` subfeature owns email templates and Gmail SMTP delivery.
- Controllers handle HTTP routes, services hold business logic, and
  repositories/entities are responsible for persistence.

This is not strict HMVC: the application is a REST API and has no view layer,
and several services are currently empty scaffolds. The module boundaries
provide a place to implement and test each feature independently.

The gateway health check is `GET /health`. The users service health check is
`GET /health`. If the users service cannot be reached, the gateway responds
with `502 Bad Gateway`.

## Run locally

Start the users service in one terminal:

```bash
npm run start:users-service:dev
```

Start the gateway in another terminal:

```bash
npm run start:gateway:dev
```

Set `USERS_SERVICE_URL` to override the gateway's default
`http://localhost:3001`. The users service listens on `USERS_SERVICE_PORT` (or
`PORT`) and defaults to `3001`; the gateway listens on `PORT` and defaults to
`3000`.

## Run with Docker Compose

```bash
docker compose up --build
```

Only the gateway is published to the host on port `3000`; the users service is
available to it over the Compose network.

## Next service boundaries

The project diagram also identifies mapping, alerts, reports, and prevention
services. They are intentionally not scaffolded in this first migration step:
their current controllers and business logic do not exist yet. When introduced,
give each service its own application, data ownership, health endpoint, and
explicit gateway route rather than routing unknown paths to a default service.

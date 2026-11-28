# PostgreSQL

The users service connects to PostgreSQL using TypeORM. The default database
name is `lightway_cameroon`.

## Use PostgreSQL installed on the host

Create the `lightway_cameroon` database and a PostgreSQL user on your machine.
Copy `.env.example` to `.env`, then set the credentials for that user and the
host/port of your PostgreSQL server. For example, with `psql`:

```sql
CREATE USER lightway WITH PASSWORD 'replace_with_a_strong_local_password';
CREATE DATABASE lightway_cameroon OWNER lightway;
```

When running the service directly on the host, use `DATABASE_HOST=localhost`.
If you run the application through Docker Compose, use
`DATABASE_HOST=host.docker.internal` so the container reaches PostgreSQL on the
host. PostgreSQL must accept connections from the application.

## Run the users service outside Docker

Run PostgreSQL on the host and configure `DATABASE_HOST`, `DATABASE_PORT`,
`DATABASE_NAME`, `DATABASE_USER`, and `DATABASE_PASSWORD` in `.env`. Nest loads
that file when starting the service.

TypeORM synchronizes entity schemas outside production. In production,
synchronization is disabled; schema changes should be applied through database
migrations.

# PostgreSQL

The users service connects to PostgreSQL using TypeORM. The default database
name is `lightway_cameroon`.

## Use PostgreSQL installed on the host

Create the `lightway_cameroon` database and a PostgreSQL user on your machine.
The repository includes a local `.env` configuration. Change its database
password if needed so it matches the credentials on your PostgreSQL server.

Connect as a PostgreSQL administrator, for example:

```powershell
psql -h localhost -p 5432 -U postgres -d postgres
```

Then create the application user and database:

```sql
CREATE USER lightway WITH PASSWORD '12345';
CREATE DATABASE lightway_cameroon OWNER lightway;
```

The password in this local example is only for development. Replace it with a
strong local password and update `DATABASE_PASSWORD` in `.env` to match. If the
role or database already exists, do not run the corresponding `CREATE`
statement again; update the role password with `ALTER USER` if necessary.

When running the service directly on the host, use `DATABASE_HOST=localhost`.
If you run the application through Docker Compose, use
`DATABASE_HOST=host.docker.internal` so the container reaches PostgreSQL on the
host. PostgreSQL must accept connections from the application.

## Run the users service outside Docker

Run PostgreSQL on the host and configure `DATABASE_HOST`, `DATABASE_PORT`,
`DATABASE_NAME`, `DATABASE_USER`, and `DATABASE_PASSWORD` in `.env`. Nest loads
that file when starting the service.

With `NODE_ENV=development`, TypeORM's `synchronize` option creates the
registered entity tables when the users service starts. These include `users`,
`roles`, `permissions`, `user_roles`, and `role_permissions`.
There is no separate table-creation command for local development. In
production, synchronization is disabled; schema changes should be applied
through database migrations.

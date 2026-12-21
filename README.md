# PostalService

Postal service course project with an Express/TypeScript API and a
React/TypeScript web client.

## Applications

- [`Api`](./Api) contains the HTTP API, database migrations, mail integration,
  and authentication services. See [`Api/README.md`](./Api/README.md).
- [`Web`](./Web) contains the responsive customer authentication UI. See
  [`Web/README.md`](./Web/README.md).

## Container architecture

The production-like local deployment consists of four containers:

- `database` — PostgreSQL with persistent data;
- `mailpit` — local SMTP server and mail viewer;
- `api` — the compiled Express API; it runs pending TypeORM migrations before
  accepting traffic;
- `nginx` — the only application entry point. It terminates HTTPS, proxies
  `/api/*` to the API over the internal Docker network, and serves the compiled
  React application directly.

There is deliberately no separate frontend runtime container. The Nginx image
uses a Node.js build stage and copies the resulting `Web/dist` files into its
final image.

## Run the complete system locally

Copy the example environment and replace the database and JWT secrets. For an
existing local `.env` without `DATABASE_URL_DOCKER`, Compose builds the internal
database URL from the PostgreSQL settings automatically. If the password
contains URL-special characters, set `DATABASE_URL_DOCKER` explicitly and use a
URL-encoded password in it.

```bash
cp .env.example .env
docker compose up -d --build --wait
```

Open:

- application: `https://localhost:4380`;
- Mailpit: `http://127.0.0.1:8025`.

Nginx generates a self-signed certificate for `localhost` and `127.0.0.1` on
the first start and keeps it in the `nginx_certs` volume. The browser will show
a certificate warning until this local certificate is trusted manually.
Requests to port 80 are redirected to HTTPS. PostgreSQL, SMTP, and the Mailpit
UI remain bound to loopback by default; the API has no published host port.

Useful commands:

```bash
make deploy  # Build and deploy API + frontend, then wait for health checks
make watch   # Keep watching Api/ and Web/ and redeploy changed services
make status
make logs
make down
```

`make deploy` is the normal one-command local deployment. The API Dockerfile
compiles the server, and the Nginx Dockerfile builds `Web` in a Node stage and
copies the resulting `dist` into the Nginx image. It also recreates only the
containers whose images changed and reuses cached dependency layers, so there
is no need to run `npm run build`, copy `Web/dist`, or rebuild containers by
hand.

`make watch` first performs the same deployment, then uses Docker Compose Watch
to monitor the API and frontend source trees. Saving an API change rebuilds and
recreates `api`; saving a frontend or Nginx configuration change rebuilds and
recreates `nginx`. Press `Ctrl+C` to stop watching; the detached application
continues running. Compose Watch requires Docker Compose 2.22 or newer.

`docker compose down` preserves the PostgreSQL and certificate volumes. Do not
add `--volumes` unless their deletion is intentional.

## Source-level development

Start PostgreSQL and Mailpit, then run the API and web client in separate
terminals:

```bash
docker compose up -d database mailpit

cd Api
npm install
npm run migration:run
npm run dev
```

```bash
cd Web
npm install
npm run dev
```

The API runs at `http://127.0.0.1:3000`, the web client at
`http://localhost:5173`, and Mailpit at `http://127.0.0.1:8025`.

## Demo data

The optional demo seed works on Linux and Windows and preserves existing
records. It creates realistic sample data for six Belarusian cities and eight
European capitals (Warsaw, Vilnius, Riga, Berlin, Prague, Vienna, Paris, and
London). The dataset includes 84 clients, 28 postal operators, an
administrator, five approved contractors, a pending application and tariff
request, domestic and international carrier schedules, and 286 tracked postal
items with different delivery statuses. Existing city warehouses are reused.
The names, contact details, and postal records are fictional.

With Docker running, execute from the repository root in either Bash or
PowerShell:

```bash
docker compose up -d --build --wait
docker compose exec api npm run seed:demo:prod
```

For source-level development with PostgreSQL running, execute from the root:

```bash
cd Api
npm run seed:demo
```

Both commands run pending database migrations and populate the demo records
in a single transaction. Running the seed again adds any missing seed data
groups and preserves existing records and passwords. The first run prints a randomly generated shared
initial password for the demo accounts, including
`admin@postal-demo.example`, `client01@postal-demo.example`,
`operator.minsk@postal-demo.example`,
`warehouse.minsk@postal-demo.example`, `carrier1@postal-demo.example`,
and `carrier4@postal-demo.example` (international carrier).
To use the same password when extending a previously seeded database or
on another computer, supply it explicitly, for example:

```bash
docker compose exec -e DEMO_SEED_PASSWORD="your-demo-password" api npm run seed:demo:prod
```

The supplied password must be between 12 and 128 characters. Shipment and
flight dates are relative to the day the seed is run.


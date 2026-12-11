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

Copy the example environment and replace the database and JWT secrets. The
password embedded in `DATABASE_URL_DOCKER` must match `POSTGRES_PASSWORD` (and
must be URL-encoded if it contains URL-special characters).

```bash
cp .env.example .env
docker compose up -d --build --wait
```

Open:

- application: `https://localhost`;
- Mailpit: `http://127.0.0.1:8025`.

Nginx generates a self-signed certificate for `localhost` and `127.0.0.1` on
the first start and keeps it in the `nginx_certs` volume. The browser will show
a certificate warning until this local certificate is trusted manually.
Requests to port 80 are redirected to HTTPS. PostgreSQL, SMTP, and the Mailpit
UI remain bound to loopback by default; the API has no published host port.

Useful commands:

```bash
docker compose ps
docker compose logs -f api nginx
docker compose up -d --build --wait
docker compose down
```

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

## CI/CD

The workflow in `.github/workflows/deploy-main.yml` runs only when a pull
request from `dev` to `main` is merged, or when it is started manually through
`workflow_dispatch`. It performs the following stages:

1. On a GitHub-hosted runner, build, lint, and test the API against PostgreSQL.
2. Build the web application and both deployment images.
3. On a Linux self-hosted runner, rebuild the images and update the Compose
   deployment. PostgreSQL data and the generated TLS certificate are retained.

The deployment target is local, so GitHub cannot reach it with a hosted runner.
Register a Linux self-hosted runner on the Docker host and ensure its account
can execute Docker Compose v2 commands. In the repository settings, create a
`production` environment and a multiline `DEPLOY_ENV_FILE` secret containing
the complete production `.env` content. The deploy job writes that secret to
the checked-out workspace with owner-only permissions.

Protect the `main` branch so changes arrive through pull requests, and keep the
self-hosted runner dedicated to trusted repository code. Run the workflow
manually for the initial deployment if the workflow file was not yet present on
`main` when it was merged for the first time.

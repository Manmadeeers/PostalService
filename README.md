# PostalService

Postal service course project with an Express/TypeScript API and a
React/TypeScript web client.

## Applications

- [`Api`](./Api) contains the HTTP API, database migrations, mail integration,
  and authentication services. See [`Api/README.md`](./Api/README.md).
- [`Web`](./Web) contains the responsive customer authentication UI. See
  [`Web/README.md`](./Web/README.md).

## Local development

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

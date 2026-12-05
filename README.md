# Flagship

Flagship is an open-source, self-hosted feature flag service with a browser dashboard and a TypeScript Node SDK. The SDK evaluates flags locally and keeps the last valid snapshot when the API is unavailable.

## Run locally

Use Node.js 24 or later and pnpm. Clone the repository if you do not already have a local copy.

```bash
git clone https://github.com/averif/flagship.git
cd flagship
```

```powershell
pnpm install --frozen-lockfile
$env:ADMIN_TOKEN = node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
pnpm start
```

Open [localhost:3000](http://localhost:3000) and connect with the value of `$env:ADMIN_TOKEN`. Save the example flag and create an SDK key in the dashboard.

In a second terminal, set `FLAGSHIP_SDK_KEY` to the key you copied and run the demo. Toggle the example flag in the dashboard to see the value update.

```powershell
$env:FLAGSHIP_SDK_KEY = '<your SDK key>'
pnpm --filter @flagship/sdk-node demo
```

## API

Pass credentials in the `Authorization: Bearer <token>` header.

| Routes | Credential |
| --- | --- |
| `GET /`, `GET /health` | Public |
| `GET /flags`, `POST /flags`, `GET /flags/:key`, `PUT /flags/:key`, `DELETE /flags/:key` | Admin token |
| `GET /keys`, `POST /keys`, `DELETE /keys/:id` | Admin token |
| `GET /snapshot`, `GET /events` | SDK key |

Create an SDK key with `POST /keys` and a JSON body containing `name`. The response includes the secret once. Keep the token and SDK keys in server-side environment variables.

## Data and hosting

The API listens on port `3000` by default. Set `PORT` to override it and `FLAGSHIP_DB` to an absolute path on a persistent volume when hosting the API. The default database is `flagship.sqlite` in the API working directory. Database tables are created on startup. Run a single API instance with a persistent disk and serve it over HTTPS.

## Checks

```powershell
pnpm typecheck
pnpm test
node load-test/snapshots.mjs
```

The load test uses the same `FLAGSHIP_SDK_KEY` and defaults to 300 requests at concurrency 10. Override either with `FLAGSHIP_REQUESTS` and `FLAGSHIP_CONCURRENCY`. Set `FLAGSHIP_URL` for a different API address.

## Project structure

| Directory | Purpose |
| --- | --- |
| `api/` | Hono API, authentication, and SQLite storage |
| `evaluate/` | Shared flag evaluation and targeting logic |
| `sdk-node/` | TypeScript SDK for Node.js applications |
| `react-node/` | Browser dashboard assets |
| `load-test/` | Snapshot load test |

Contribution suggestions, bug reports, and pull requests are welcome.

## License

[MIT](LICENSE). Made by Yasir Khan.

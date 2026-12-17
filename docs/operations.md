# Running Milepost

[Home](../README.md) · [API examples](api.md) · [Data handling](../SECURITY.md)

## First start

From the repository root, use Bash and Docker Compose v2 on a machine running Linux containers. The initial image build downloads dependencies. You can run the app without installing Node locally. Ports 3000, 55438 and 56389 must be free on loopback.

```sh
docker compose version
bash scripts/demo.sh start
bash scripts/demo.sh status
```

Wait for the three containers to report healthy. Open [the home screen](http://localhost:3000/) and choose **Take a tour** or go directly to [the import exercise](http://localhost:3000/?guide=1). The seed has 17 trips and three exceptions. A first import brings the count to 19.

| Task | Command |
| --- | --- |
| Start with Fast Refresh | `bash scripts/demo.sh start` |
| Start a production build on x86-64 Linux | `bash scripts/demo.sh stable` |
| Check health | `bash scripts/demo.sh status` |
| Inspect recent app logs | `bash scripts/demo.sh logs` |
| Call all three MCP tools | `bash scripts/demo.sh mcp` |
| Stop and keep the data | `bash scripts/demo.sh stop` |
| **Erase the local demo session** and reseed | `bash scripts/demo.sh reset` |

The launcher uses the Compose project `milepost-interview-on`. The reset command removes this project’s PostgreSQL and Redis volumes. It does not reset the route meter. There is no HTTP reset route. The [hosted walkthrough](../walkthrough/README.md) has separate state and resets on refresh.

## Network and configuration

[main.ts](../api/src/main.ts) starts the Nest application. Compose injects variables into the container before [the launcher](../scripts/start.mjs) starts Node. [StorageModule and Db](../api/src/storage/db.ts) read them from `process.env`. Direct Node runs use loopback defaults for PostgreSQL and Redis. No application-level `dotenv` loader is needed.

`app.enableShutdownHooks()` lets Nest run its lifecycle hooks when the process receives a signal such as `SIGTERM`. The launcher forwards stop signals to its child processes. The API and [worker](../api/src/jobs/worker.ts) each register their own hooks. In each process, `Db.onModuleDestroy()` disconnects Prisma.

| Setting | Default or purpose |
| --- | --- |
| `WEB_HOST`, `PORT` | The launcher defaults to 127.0.0.1 and 3000. Compose sets the container listener to 0.0.0.0 and publishes only to loopback. |
| `DATABASE_URL` | Prisma uses PostgreSQL at `db:5432` inside Compose or port 55438 on loopback for host tests. |
| `REDIS_HOST`, `REDIS_PORT` | BullMQ uses `redis:6379` inside Compose or port 56389 on loopback for host tests. |
| `MILEPOST_WATCH` | The development image enables TypeScript compilation and backend reload. |
| `MILEPOST_GOOGLE_ROUTES_KEY`, `MILEPOST_ROUTE_LEDGER` | Optional server settings. No key is required for sample imports, map previews, city data, Bank of Canada or MCP. |

NestJS listens on port 3311 inside the app container. Next.js forwards API requests to it. The MCP bridge uses stdio. Keep the local services on loopback. The seeded database credentials are disposable development defaults.

### Optional Google Routes

A clean checkout uses manual planned kilometres. To enable automatic one-way estimates on Linux, use a restricted Routes API key only if you have authorized usage and understand the provider’s [billing terms](https://developers.google.com/maps/documentation/routes/usage-and-billing). Restrict the key to the server’s outbound IP and Routes API.

1. Use a private configuration directory at `${XDG_CONFIG_HOME:-$HOME/.config}/milepost`. Set owner-only permissions (0700).
2. Use a local editor to create `routes.env` inside it, with mode 0600. The single line must be `MILEPOST_GOOGLE_ROUTES_KEY=<your restricted value>`. Keep the file outside the project. The launcher reads it without executing it.
3. Create a `requests` subdirectory with mode 0700 and the same owner. The unprivileged container user must own the mounted directory. The meter refuses requests if the owner or permissions differ.
4. Restart with `bash scripts/demo.sh start`. A successful check at [route status](http://localhost:3000/api/routes/status) indicates configuration. The final check happens at request time. Selecting a sample can use one request.

The [provider notes](traffic.md) cover the two endpoints, 500-attempt local meter and manual fallback. Do not share rendered Compose configuration or credentials.

## Development

Next.js watches the mounted web source. Node watches the compiled API and worker. Rerun the launcher after changing dependencies, schema, build files or scripts. The log refreshes its dashboard every three seconds when visible and on window focus. An open review keeps its draft and counter. A stale decision returns HTTP 409.

The local worker fetches the [Bank of Canada FXUSDCAD series](https://www.bankofcanada.ca/valet/observations/FXUSDCAD/json?recent=30) on request. The timeout is 6.5 seconds. Failed syncs retain the last rate. The initial fallback is 1.4412 CAD per USD dated December 15, 2026. Approved amounts stay fixed.

## Download a tested build

[GitHub Actions](https://github.com/toxajin/milepost/actions/workflows/check.yml) tests branches submitted as pull requests, pushes to main, version tags and manual runs. The workflow runs Vitest, checks documentation, scans the guest assets, builds both Linux x86-64 Docker images, checks guest isolation and exercises the production app against PostgreSQL and Redis with Playwright. No Google key is configured.

After a successful main build, sign into GitHub and download the **milepost-<commit>** artifact from the run summary within seven days. The **vX.Y.Z** tag workflow also attaches the tested archives to [GitHub Releases](https://github.com/toxajin/milepost/releases). Only that final release job can write to the repository. Pull requests run the checks without publishing. Updating the live site is a separate operation.

Extract the Actions ZIP, or download both archives, `COMMIT` and `SHA256SUMS` from the same release. In that directory, verify the files and load both images.

```sh
sha256sum --check SHA256SUMS
revision=$(cat COMMIT)
docker load -i milepost-linux-amd64.tar.gz
docker load -i milepost-guest-linux-amd64.tar.gz
```

To try just the walkthrough, run this command and open [the guest site](http://127.0.0.1:13008/). Stop with Ctrl+C.

```sh
docker run --rm --read-only --cap-drop ALL --security-opt no-new-privileges \
  -p 127.0.0.1:13008:3400 -e PUBLIC_HOST=127.0.0.1:13008 "milepost-guest:$revision"
```

For the full stack, use the same shell in the corresponding source checkout with the default ports free. The override selects the image you just loaded. The database and queue images may require a download. Open [the full app](http://localhost:3000/). Stop the stack with the final command when finished.

```sh
export MILEPOST_IMAGE="milepost:$revision"
docker compose -p milepost-build -f compose.yaml -f infra/compose.release.yaml up --no-build -d --wait
# After the demo
docker compose -p milepost-build -f compose.yaml -f infra/compose.release.yaml down
```

## Verify changes

For source checks use Node.js 24 and npm. The [GitHub workflow](../.github/workflows/check.yml) supplies clean PostgreSQL and Redis services, runs Chromium against the full stack and checks the [guest trip form in WebKit](../walkthrough/check-form.mjs). Playwright connects to the production container on the runner’s loopback interface. Never point a mutating test suite at a saved session.

```sh
npm ci
npm run build
npm test
npm run docs:check
npm run walkthrough
```

For a local browser run alongside your main demo, use Compose 2.24.4 or newer for the isolated port overrides. These commands use a separate database, queue and image with Google Routes disabled. Start with a fresh `milepost-repo-qa` project and port 13009 free. Use Bash in the repository root.

```sh
npx playwright install chromium
qa=(docker compose -p milepost-repo-qa -f compose.yaml -f infra/compose.live.yaml -f infra/compose.test.yaml)
"${qa[@]}" up -d --build --wait
MILEPOST_E2E_EXTERNAL=1 MILEPOST_BASE_URL=http://127.0.0.1:13009 npm run e2e
```

If Chrome is already installed, you can skip the browser download and export `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` with its absolute path. The suite modifies its test database. After the run, remove only that disposable stack and its volumes in the same shell.

```sh
"${qa[@]}" down --volumes
```

## Troubleshooting

| Symptom | Action |
| --- | --- |
| A port is already in use | Inspect `docker compose ls` and the launcher status. Stop only the conflicting instance you own or use the test configuration on 13009. |
| The dashboard is still loading | Check the health table and app logs. Initial Prisma generation, migrations and Next.js compilation take time. |
| The first import shows three unchanged rows | This session already processed the file. Inspect the receipts or use a fresh guest tab. Reset only if you can discard the local session. |
| A route estimate is unavailable | Enter planned kilometres manually. Confirm the two addresses, server configuration and remaining quota. |
| The live city feed or rate sync fails | Check the source timestamp. A dated city snapshot or seeded FX value is explicitly labelled. |
| An approval returns 409 | Reopen the trip, review the latest state and submit a new decision if appropriate. |
| A test expects 17 trips and finds more | Recreate only the disposable test project before the next run. |

## Code navigation

Open `START-HERE.html` in a browser after downloading the source. The first tab follows 22 steps through the code. The second searches Graphify’s static symbol relationships. VS Code users can also open the [CodeTour file](../.tours/architect-milepost.tour).

To regenerate after code changes, use `graphify extract . --code-only --no-cluster --max-workers 2 --force` followed by `node scripts/tour.mjs`. The latter checks the anchors and rebuilds both HTML copies and the CodeTour file. The generated guide runs without Graphify installed.

## Deployment scope

The [isolated guest build](../walkthrough/README.md) serves a fixed asset list and metered route estimates. It has no access to the local API, PostgreSQL, Redis or MCP. Keep [private Compose](../infra/compose.private.yaml) separate from the guest host. The [Kubernetes manifests](../infra/kubernetes/README.md) are a separate exercise for an approved test cluster.

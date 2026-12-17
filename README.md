# Milepost

[![Build and browser tests](https://github.com/toxajin/milepost/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/toxajin/milepost/actions/workflows/check.yml) · [Download a tested build](docs/operations.md#download-a-tested-build)

**What happens when a fleet partner sends the same mileage report twice?** Milepost imports trips, flags ambiguous drivers and distance discrepancies, and exports only approved mileage. The sample lets you submit the same file twice at once and inspect both job receipts.

[**Try the live demo**](https://cardata-interview.knota.ca/) · [Run the guided import](https://cardata-interview.knota.ca/?guide=1) · [Read the architecture](docs/architecture.md) · [Explore the API](docs/api.md)

[![Two completed import jobs. The fleet has 19 trips before and after the replay, with all 13 approved estimates unchanged.](evidence/Milepost-results.png)](https://cardata-interview.knota.ca/?guide=1)

## Try it in 90 seconds

The [guided import](https://cardata-interview.knota.ca/?guide=1) works without a login. Refresh the guest page for a fresh run.

| Action | What to look for |
| --- | --- |
| **Import sample trips** | The [three-row CSV](samples/routes.csv) adds two trips and corrects one. The count rises from 17 to 19. |
| Pick **North team · D-218**, then **Approve trip** | Two records share the name Sam Altman. The dispatch ID disambiguates this trip. Try South first to see the guard. |
| **Use dispatch note** → **Approve trip** | A 41 km shortfall exceeds the 10% tolerance. Approval requires an explanation. |
| **Run two imports** → **Inspect both jobs** | Each receipt reports three unchanged rows. The trip count and approved amounts stay fixed. |
| **Download approved CSV** | The file has 13 approved rows on a clean run. Names, notes and unresolved trips stay out. |

On the [home screen](https://cardata-interview.knota.ca/), the fleet planned 130 km from Niagara Falls City Hall to Toronto City Hall. The driver reported 147 km. Choose **Take a tour**. Use the topic menu to jump to **Traffic history**. **Explore here** lets you choose a date, replay Toronto collision reports and inspect individual reports. Nearby incidents give the reviewer a lead to check with dispatch. They cannot establish the route a driver actually took.

## Run the full stack

Use Docker with Compose v2 and Bash from the repository root. The first build needs Internet access. No API key or local Node installation is required for the import exercise.

```sh
bash scripts/demo.sh start
```

Open [localhost:3000](http://localhost:3000/) or go straight to the [local import exercise](http://localhost:3000/?guide=1). The initial build starts PostgreSQL, Redis, the NestJS API, the BullMQ worker and Next.js. The database persists between restarts.

| | [Hosted guest](https://cardata-interview.knota.ca/) | [Local app](http://localhost:3000/) |
| --- | --- | --- |
| Import and review | Shared TypeScript rules, state and receipts in the current tab | NestJS, BullMQ, Redis and Prisma transactions in PostgreSQL |
| Maps and city data | Google Maps, metered Google Routes, Toronto collisions and separate Calgary travel times | Same map and city data. Enter planned km manually unless Routes is configured. |
| Currency and tools | Recorded FX observation and simulated MCP responses | Live Bank of Canada sync and three read-only MCP tools over stdio |
| Reset | Reload the tab | `bash scripts/demo.sh reset` deletes the local demo database and queue |

Stop with `bash scripts/demo.sh stop` to keep the data. See [setup and troubleshooting](docs/operations.md) for ports, health checks, optional configuration and isolated tests.

## Follow one request through the code

| Question | Start here |
| --- | --- |
| Where does the UI submit a report and poll its status? | [React guide](web/components/guided-demo.tsx) → [local transport](web/lib/transport.ts) |
| Where are routes and trip records? | [HTTP routes](docs/api.md) · [Controllers](api/src/trips/) · [Sample stops](api/src/demo/routes.ts) · [Address search](web/lib/address-search.ts) · [Prisma models](api/prisma/schema.prisma) |
| How does NestJS wire the API? | [main.ts](api/src/main.ts) → [AppModule](api/src/app.module.ts) → [TripsModule](api/src/trips/trips.module.ts) → [controller](api/src/trips/trips.controller.ts) → [service](api/src/trips/trips.service.ts) |
| Where do environment variables come from? | [Compose](compose.yaml) → [process launcher](scripts/start.mjs) → [Prisma and Redis](api/src/storage/db.ts) · [Shutdown and configuration](docs/operations.md#network-and-configuration) |
| What makes retries safe? | [Worker](api/src/jobs/worker.ts) → [transaction](api/src/jobs/imports.ts) → [revision rules](api/src/trips/rules.ts) → [schema](api/prisma/schema.prisma) |
| How are third-party failures handled? | [Route provider](api/src/demo/route-provider.ts) · [Toronto archive adapter](web/lib/traffic.ts) · [MCP server](api/src/mcp/server.ts) |
| How can I check the results? | [Vitest](api/test/) · [Playwright](e2e/) · [recorded test results](evidence/verification.md) · [CI workflow](.github/workflows/check.yml) |

After downloading the repository, open `START-HERE.html` locally for the 22-step code tour and Graphify symbol search. The same tour runs at [localhost:3000/code-map.html](http://localhost:3000/code-map.html) with the app running.

## More detail

[Architecture and trade-offs](docs/architecture.md) · [API and CSV contracts](docs/api.md) · [Maps and traffic sources](docs/traffic.md) · [Guest build](walkthrough/README.md) · [Kubernetes and autoscaling](infra/kubernetes/README.md) · [Security](SECURITY.md) · [Data and asset credits](NOTICE.md)

Milepost is an independent interview project with no affiliation to Cardata. The driver records, trips and dispatch decisions are fictional. Public names are used only as examples. The app makes no payments. Use public locations and synthetic data only.

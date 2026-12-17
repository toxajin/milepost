# Browser walkthrough

Open [Check trip mileage](https://cardata-interview.knota.ca/) to see the drive from Niagara Falls City Hall to Toronto City Hall. Use **Add trip** for a one-way estimate. Choose **Traffic history** and **Replay** for archived Toronto collisions along the Gardiner Expressway. **Take a tour** starts the optional guide. The [map notes](../docs/traffic.md) explain the sources, date range and limitations.

Open the [guided page](https://cardata-interview.knota.ca/?guide=1) to import trips, select D-218, explain 41 missing kilometres and compare two replays. [The trip log](https://cardata-interview.knota.ca/?log=1) also includes CSV preview, approval history, driver totals and a simulated reviewer sign-in. Anyone with the link can try it. No real credentials are requested. Use synthetic examples only.

The walkthrough runs with React, TypeScript and the [shared domain rules](../api/src/trips/rules.ts). The [build script](build.mjs) uses Vite to replace the local HTTP client with [in-memory operations](transport.ts). The [guest server](serve.mjs) serves only approved assets and a capped Google Routes lookup for sample and user-entered street addresses. The browser uses the Toronto Police collision archive, separate Calgary travel times and interactive Google Maps frames. Trip state stays in the tab. A private server meter counts provider attempts. Refreshing restores the example trips and leaves that limit intact.

| What you can show | Browser | Local full stack |
| --- | --- | --- |
| Google Maps | Inline directions for 17 samples and confirmed public addresses, plus a capped server estimate | Same public addresses through NestJS |
| Travel times | City of Calgary segment readings with a dated backup | Same source |
| Add trip | In-memory single-row import with review | The same import API, worker and database as CSV |
| City incidents | Toronto collisions with a dated September 15 backup | Same browser code and source |
| Three-row import, matching and duplicate checks | In-memory checks on the same sample | BullMQ jobs and Prisma transactions |
| Two runs | Two independent browser receipts | Two queue job IDs and before/after database snapshots |
| Currency | A recorded observation and the seed | Bank of Canada Valet and the seed |
| Read-only tools | Simulated response from this tab | Actual MCP stdio server |
| Architecture | How it works | Interactive source map, Graphify and receipts |

## Verify locally

Run from the project root after `npm ci`. These commands build the separate guest image and start only that version on port 13008.

```sh
npm run walkthrough
docker build -t milepost-walkthrough:browser-v12 walkthrough
export MILEPOST_PREVIEW_HOST=127.0.0.1:13008 MILEPOST_PREVIEW_PORT=13008
docker compose -p milepost-static-qa -f infra/compose.walkthrough.yaml up -d --wait
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/google-chrome node walkthrough/check.mjs
npx playwright install webkit
node walkthrough/check-form.mjs
docker compose -p milepost-static-qa -f infra/compose.walkthrough.yaml down
```

The [WebKit form check](check-form.mjs) exercises touch and keyboard selections, date bounds, driver changes, distance validation and save through approval at six widths. It simulates reduced keyboard space and intercepts provider calls. Actual iOS keyboard and date-picker chrome require a physical device.

The check also accepts `MILEPOST_CHECK_URL` for a deployed guest site. It verifies guest operation, the demo account, isolation on refresh, mobile layouts and inaccessible service routes. Use [the operations guide](../docs/operations.md) for real local integration tests.

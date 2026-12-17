# Security and data handling

This is a synthetic interview exercise. Use fictional drivers, public addresses and sample files. It does not process payments. Treat the local stack as a private development environment.

## What leaves the browser

| Action | Destination and data |
| --- | --- |
| Use the hosted trip log | Guest trip data stays in JavaScript memory in that tab. Downloads remain on your device. The optional reviewer profile is a simulation. |
| Use the local log | NestJS receives the CSV and review decisions. Redis holds queued payloads and bounded receipts. PostgreSQL stores trips, notes, approvals and events until reset. |
| Display a route | Google Maps receives the two sample or selected addresses in a directions frame. The browser omits the referrer. Custom maps reopen for the same trip and route in this tab. Other imported addresses require an explicit choice. |
| Search addresses | The browser fetches the same static Niagara Falls and Toronto street directory for every visitor. Matching runs locally. No search terms are sent to a provider. |
| Calculate a drive | Choosing both stops or confirming a manual pair starts a delayed estimate. The server resolves a sample index or validates two public addresses. Only the two addresses and fixed routing options go to Google Routes. The key stays on the server. |
| Look up road conditions | The browser reads the Toronto Police collision archive and a separate Calgary travel times feed. Only the date changes for archive requests. The radius and pin selection are local. Opening the external pin link shares its public coordinates with Google. |
| Refresh FX | The local worker requests the public FXUSDCAD series from Bank of Canada Valet. The guest uses a recorded observation. |

See [provider terms and sources](NOTICE.md). Hosting and data providers can receive IP addresses and standard request metadata. A history of personal travel would require a different security and retention model.

## Deployment boundaries

- [Compose](compose.yaml) binds the app, PostgreSQL and Redis to loopback. Its database password is a public development default. Do not expose these ports or reuse the default for another service. The local API has no user authentication. Other local processes can access it.
- The [guest server](walkthrough/serve.mjs) allows only the built assets and a read-only route estimator. Its image excludes the private API, database, queue and MCP tools. It has no trip-write or reset endpoint. The policy for crawlers is independent of access control.
- The optional [private stack](infra/compose.private.yaml) and [Kubernetes examples](infra/kubernetes/README.md) are separate configurations. They require their own secrets. The guest sign-in cannot protect a backend.
- The MCP server provides only three queries. It projects selected fields and leaves out names and notes. The local dashboard itself does contain synthetic names and notes.

## Provider credentials and cost

The full mileage exercise works without a key. Use the [optional local setup](docs/operations.md#optional-google-routes) only with your own authorized account. Keep secrets outside the repository and restrict them to the server and Routes API. Never put them in `NEXT_PUBLIC_*` variables, browser URLs, Docker build arguments, screenshots, logs or example files. Docker administrators can read container environments.

The [shared route provider](api/src/demo/route-provider.ts) reserves one persistent slot before a request. Each configured installation allows at most 500 attempts per meter, including failures. Each process also allows one request at a time and five starts per minute. The two demo installations have independent meters. They do not reset with the database. Creating more meters would increase the total possible usage. An application limit does not enforce an account-wide free tier or prevent charges elsewhere.

The guest estimator restricts the request size, fields, origin and fetch metadata. Clients outside a browser can construct their own headers. The budget check still applies. Do not treat these headers as proof of identity.

## Reporting a problem

Send the maintainer a private report with the affected component, steps using synthetic inputs and observed behavior. Leave out credentials and personal data. If a secret is exposed, revoke or rotate it with the provider first. Removing a file from the latest commit leaves prior history intact.

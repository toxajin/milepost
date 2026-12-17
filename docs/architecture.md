# How a report becomes an approved trip

[Home](../README.md) · [API contracts](api.md) · [Run the application](operations.md)

A fleet partner can correct yesterday’s data or retry a file after a timeout. A reviewer can be editing a trip at the same time. The system needs to answer two separate questions. Which version did the partner send? Is the reviewer looking at the latest local record?

## One import on localhost

```mermaid
sequenceDiagram
    participant UI as React / Next.js
    participant API as NestJS
    participant Q as BullMQ / Redis
    participant W as Worker
    participant DB as PostgreSQL
    UI->>API: POST /api/jobs/import
    API->>API: Validate CSV and reject duplicate IDs
    API->>Q: Enqueue report
    Q-->>API: Job ID
    API-->>UI: 202 Accepted and job ID
    Q->>W: Deliver job
    W->>DB: Read roster and trips in a serializable transaction
    W->>DB: Apply eligible changes and append import event
    DB-->>W: Commit
    W-->>Q: Receipt with one outcome per row
    loop Until completion or failure
        UI->>API: GET /api/jobs/:id
        API->>Q: Read job status
        Q-->>API: State and result
        API-->>UI: Receipt when available
    end
    UI->>API: GET /api/dashboard
    API->>DB: Read a consistent snapshot
    DB-->>API: Trips, roster, events and rate
    API-->>UI: Updated trip log
```

The [launcher](../scripts/start.mjs) applies Prisma migrations before startup. The [Next.js rewrite](../web/next.config.mjs) forwards `/api/*` to NestJS on loopback port 3311. [TripsModule](../api/src/trips/trips.module.ts) injects the queue and [database client](../api/src/storage/db.ts) into [TripsService](../api/src/trips/trips.service.ts). An advisory lock serializes initial seeding across application replicas.

The worker revalidates the file and processes up to two jobs at a time. BullMQ allows three attempts with exponential backoff starting at one second. Each attempt runs the [import](../api/src/jobs/imports.ts) in a single database transaction. A failed transaction commits no partial modifications. A valid file can contain both eligible and skipped rows. A conflict on a single source row is a recorded outcome.

## Three identifiers serve different purposes

| Field | Example | What changes it |
| --- | --- | --- |
| Job ID | `2` or `3` | Every accepted delivery gets its own receipt. |
| Trip ID and source `version` | `TR-1814`, version `2` | The partner revises the report. The trip ID is the PostgreSQL primary key. |
| Local `change` | `1`, then `2` | An applied correction, approval or reopening increments the local counter. |

The [revision function](../api/src/trips/rules.ts) evaluates each incoming row against the current trip in this order.

| Condition | Outcome | Database effect |
| --- | --- | --- |
| ID is new | `new` | Create the trip and assess it against the roster. |
| Incoming version is lower | `stale` | Keep the current version. |
| Same version, identical parsed input fields | `unchanged` | Preserve all decisions and amounts. |
| Same version, different input fields | `conflict` | Keep the current trip and surface the disagreement. |
| Higher version, approved trip | `locked` | Require a reviewer to reopen the trip before applying a correction. |
| Higher version, open trip | `updated` | Reassess the driver and distance, clear the note and increment `change`. |

For example, the [sample](../samples/routes.csv) revises the Niagara Falls to Toronto plan from 130 to 146 km. The reported 147 km stays the same. The other two rows are new. After the first commit, either replay compares with the saved source fields and returns three `unchanged` outcomes. A crash between commit and queue acknowledgement can still cause redelivery. The guarantee demonstrated here is that a retry of the same revision preserves trip state. [The browser test](../e2e/mileage.spec.ts) checks both receipts against the database snapshot.

## Human review and finance

- **Identity.** The roster matches names after trimming, collapsing spaces and lowercasing. Only a unique match assigns an ID automatically. A reviewer must select a matching ID when there are multiple candidates. The [synthetic dispatch record](../api/src/demo/dispatch.ts) applies only to its exact original input. An unknown name requires a corrected source row with a roster match.
- **Distance.** An absolute difference strictly greater than 10% of the plan requires a trimmed explanation of at least three characters. The server enforces both the driver choice and the note.
- **Concurrent decisions.** A conditional update checks the trip ID and the submitted `change`. If someone else saved first, the API returns HTTP 409. The decision and its audit event commit together.
- **Exchange rates.** The worker reads the Bank of Canada FXUSDCAD series. Rates are stored in ten-thousandths of CAD per USD. A fictional 58 US cents per kilometre gives `round(reportedKm × 58 × rateUnits / 10000)` Canadian cents. Approval freezes cents. Reopening clears the frozen amount and note and recalculates the match.
- **Output.** The [finance CSV](../web/lib/data.ts) contains approved trip IDs, driver IDs, dates, kilometres and frozen CAD estimates. It initiates no payment.

## Boundaries and trade-offs

| Component | Design choice | Limitation |
| --- | --- | --- |
| Queue | Poll job IDs and retain bounded job history in Redis | A receipt can expire. The durable record is the PostgreSQL trip and event data. |
| Dashboard | Read a repeatable snapshot and poll the visible log | This small example loads the full roster and trip list. Larger fleets would need pagination and access controls. |
| Location | Compare reported mileage with a one-way plan and contextual [city reports](traffic.md) | No GPS trace or departure time is available. Incidents cannot verify a detour. |
| [MCP](../api/src/mcp/server.ts) | Start a read-only stdio server for a tool request and return projected fields | Per-call process startup adds latency. Names and notes stay out of tool responses. |
| [Hosted walkthrough](../walkthrough/README.md) | Reuse domain logic with an in-memory transport | No persistent trips, real queue receipts, live FX sync or MCP process on the guest host. |
| [Kubernetes](../infra/kubernetes/README.md) | Scale the web app and worker independently using CPU | Manifests were validated. Actual cluster scale-out remains untested. Queue depth would be a useful additional worker metric. |

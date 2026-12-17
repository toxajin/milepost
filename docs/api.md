# Local API and CSV contracts

[Home](../README.md) · [Architecture](architecture.md) · [Setup](operations.md)

Start the local app first. Next.js forwards these requests to NestJS at `http://localhost:3000/api`. The public guest site does not expose this API. Request bodies use JSON.

## Trace a sample delivery

These examples use Bash, curl and Node.js 24. Run them in one shell from the project root against a disposable local session. The import and approval commands change the local demo. The read-only dashboard provides the same CSV as the [sample file](../samples/routes.csv).

```sh
base=http://localhost:3000/api
curl -fsS "$base/dashboard" | node -p 'JSON.parse(require("node:fs").readFileSync(0)).trips.length'
```

Expect `17` on a fresh database. This function reads the CSV from disk and sends one JSON string with its newlines preserved.

```sh
submit_report() {
  node -e 'console.log(JSON.stringify({csv:require("node:fs").readFileSync("samples/routes.csv","utf8")}))' |
    curl -fsS -H 'Content-Type: application/json' --data-binary @- "$base/jobs/import" |
    node -p 'JSON.parse(require("node:fs").readFileSync(0)).id'
}
job=$(submit_report)
curl -fsS "$base/jobs/$job"
```

HTTP 202 confirms the queue accepted the job. Repeat the last GET until `state` becomes `completed` or `failed`. The first successful delivery against a clean seed returns the following counts inside `result`.

```json
{ "new": 2, "updated": 1, "unchanged": 0, "locked": 0, "stale": 0, "conflict": 0 }
```

Run the last two commands again after completion. The job ID changes. This time `unchanged` is 3 and every other count is 0. Inspect `result.decisions` for the outcome of each trip. The [browser exercise](http://localhost:3000/?guide=1) also runs two concurrent retries.

## Endpoint reference

| Method and path | Request | Successful response |
| --- | --- | --- |
| `GET /api/dashboard` | None | 200 with `trips`, `drivers`, `rate`, the latest 60 `events` at most, and `sample` |
| `POST /api/jobs/import` | `{"csv":"…"}` | 202 with a job `id` |
| `POST /api/jobs/rates` | `{}` | 202 with an ID for a Bank of Canada refresh |
| `GET /api/jobs/:id` | Numeric job ID | 200 with `state`, `attempts`, available timestamps in epoch milliseconds, `result` and `cause` |
| `POST /api/trips/:id` | Decision with the current `change` | 200 with `{"ok":true}` |
| `POST /api/tools/:tool` | `{}` or a trip `id` | 200 with the projected read-only result |
| `GET /api/routes/status` | None | 200 with `available` indicating server configuration |
| `POST /api/routes/compare` | A sample route or two addresses | 200 with a status and, on success, whole metres and minutes |

The [controller](../api/src/trips/trips.controller.ts) accepts only `import` and `rates` jobs. A malformed input returns 400. A missing trip or expired job returns 404. The queue retains up to 50 successful and 20 failed jobs with a one-hour age setting. BullMQ removes old entries as jobs finish. Save the receipt if you need it for later.

## CSV input

The parser requires this header in exactly this order.

```csv
id,version,day,name,route,planned,reported
TR-1814,2,2026-09-15,Lisa Su,Niagara Falls to Toronto,146,147
TR-1816,1,2026-09-16,Sam Altman,Hamilton to Niagara Falls,72,78
TR-1817,1,2026-09-16,Tim Cook,Toronto to Niagara Falls,130,133
```

| Field | Validation |
| --- | --- |
| `id` | `TR-` plus 4–8 digits. Duplicate IDs in the same file reject the entire file. |
| `version` | Positive integer up to 999999. A correction needs a higher source version. |
| `day` | Valid calendar date in `YYYY-MM-DD` format. |
| `name` | 1–55 characters after trimming. A unique normalized roster match supplies the driver ID. |
| `route` | 1–85 characters or a validated `origin → destination` pair up to 243 characters. Quote fields containing commas. |
| `planned`, `reported` | Whole kilometres from 1 to 2500 inclusive. |

One request can contain 1–100 rows and up to 25,000 characters. [Validation and revision rules](../api/src/trips/rules.ts) run before enqueueing and during processing. Conflicting incoming revisions appear in the job receipt.

## Approval and reopening

Read the trip’s current `change` from the dashboard just before deciding. For the untouched `TR-1815` example the initial value is 1.

```sh
curl -fsS -H 'Content-Type: application/json' \
  --data '{"change":1,"action":"approve","driverId":"D-218","note":"Confirmed against North dispatch"}' \
  "$base/trips/TR-1815"
```

Use `{"action":"reopen","change":2}` on that trip only if the current `change` is 2 and the trip is approved. Reopening clears the amount and note. A stale counter or invalid state transition returns 409. Read the latest trip and reconcile the decision before retrying. A wrong driver or missing required explanation returns 400. Notes have a 240-character limit.

The browser creates the finance download with `trip_id,driver_id,day,reported_km,estimated_cad`. The separate review export includes names, routes and unapproved records. Neither export transfers funds.

## Read-only tools and route estimates

| MCP tool | Body | Fields returned |
| --- | --- | --- |
| `review_summary` | `{}` | Fleet counts, kilometres, totals and rate metadata |
| `list_exceptions` | `{}` | Trip ID, reasons and difference in km |
| `explain_trip` | `{"id":"TR-1815"}` | Planned and reported kilometres, review state, reasons and CAD estimate |

```sh
curl -fsS -H 'Content-Type: application/json' --data '{}' "$base/tools/list_exceptions"
```

The [route controller](../api/src/trips/routes.controller.ts) accepts browser origins `http://localhost:3000` and `http://127.0.0.1:3000` with `X-Milepost-Check: route`. Supported payloads are `{"route":"Niagara Falls to Toronto"}` or `{"origin":"4310 Queen St, Niagara Falls, ON","destination":"100 Queen St W, Toronto, ON"}`. Only use public addresses. Calling a configured provider consumes a slot.

A successful estimate has `status: "ok"`, `metres` and `minutes`. A missing configuration or failed provider returns `disabled` or `unavailable`. A rejected origin returns 403. A throttled or exhausted provider returns 429. The local form supports manual entry throughout provider outages. See [privacy and limits](traffic.md) and [the separate guest transport](../walkthrough/README.md).

# Verification notes

[Home](../README.md) · [Reproduce the checks](../docs/operations.md#verify-changes) · [Guest build](../walkthrough/README.md)

These results were observed on December 16–17, 2026 with synthetic data. External readings, job IDs and timings can vary.

| Check | Observed result |
| --- | --- |
| Build | Next.js and NestJS compiled. The independent guest build passed its asset check. |
| Automated tests | [30 Vitest checks](../api/test/) and [17 Playwright tests](../e2e/) passed against a disposable environment. |
| Fresh import | The seed had 17 trips and three exceptions. The first report added two trips and corrected one. |
| Driver and variance checks | The wrong dispatch ID was rejected. The 41 km variance required an explanation. |
| Concurrent delivery | Two [HTTP 202 receipts](Milepost-receipts.png) showed three unchanged rows apiece. All 19 trip IDs and 13 approved amounts survived. [Recorded counts](concurrent-replay.json) |
| FX and MCP | Bank of Canada returned 1.4470 CAD per USD for December 16. Frozen approvals remained unchanged. Three real read-only tools returned [these fields](integrations.json). |
| Address entry and tablet layout | [WebKit](../walkthrough/check-form.mjs) selected Toronto street matches, changed the driver and date, validated both distances and saved through approval at six widths. Reduced viewport heights simulated the keyboard. A physical iPad was not used. |
| Custom directions | Selecting 301 Front St W and 290 Bremner Blvd in Toronto displayed Google Maps in both entry and review. Swapping the stops reversed the pair. Unconfirmed search text stayed local. The server returned a 1.9 km estimate, rounded to 2 km. |
| [Historical map](Milepost-traffic-history.png) | The Toronto Police archive returned 147 mappable reports on September 14 and 141 on September 15. Fifteen on September 15 were within 1 km of the Gardiner example. |
| [Interface tour](Milepost-tour.png) | All 11 Ontario steps passed in desktop Chrome. The tour made zero metered route calculations. Normal dialog shading returned after exit. |
| Guest isolation | The no-login walkthrough reset to 17 trips after refresh. All ten published assets matched the tested build. The private dashboard, reset, configuration and code map were inaccessible on the guest host. |
| [Autoscaling design](../infra/kubernetes/README.md) | Schema validation covered 15 resources. A separate [two-app and two-worker Docker exercise](replicas.json) verified seeding and cross-replica polling. Live Kubernetes scaling remains untested. |

The replay test checks trip state after concurrent deliveries. It does not guarantee exactly-once job delivery, production capacity or availability of any external service.

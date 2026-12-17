# Investigate a Niagara Falls to Toronto mileage claim

On the [public walkthrough](https://cardata-interview.knota.ca/) or [local app](http://localhost:3000/), Google Maps opens with **Niagara Falls City Hall, 4310 Queen St** and **Toronto City Hall, 100 Queen St W**. The trip and dispatch note are fictional.

1. Choose **Traffic history**. The blue band covers the Toronto leg of a possible drive along the Gardiner Expressway from Highway 427 to downtown. It covers neither the entire drive nor any driver's GPS trace.
2. Choose **Replay** and pause at a collision. Select a pin or list row, drag to pan and scroll to zoom. **Fit route** resets the view. Compare a 1 km buffer with **All Toronto**.
3. Change the date, try **Sep 30**, then select **Trip day** to return to September 15, 2026. The city's historical reports give approximate locations and hours. A nearby collision cannot establish the cause of a detour.
4. Choose **Review evidence**. The driver reported 147 km against a 130 km plan. Dispatch recorded a stop in Burlington. **See CSV correction** previews the provider’s revised 146 km plan for TR-1814. The reading remains 147 km. The revised plan brings the difference inside the 10% tolerance.

## Toronto collision archive

The [adapter](../web/lib/traffic.ts) requests one day of [Toronto Police Service collisions](https://www.arcgis.com/home/item.html?id=bc4c72a793014a55a674984ef175a6f3). It requests only the date, local hour, neighbourhood, latitude and longitude. Calendar bounds use Toronto time, including changes to daylight saving time. January 1, 2014 through September 30, 2026 is the verified range for this build. A newer trip explicitly opens the example date. A different itinerary opens the citywide view.

The adapter validates the response, rejects invalid hours and locations, and flags incomplete results. The request is limited to 500 rows. Reports sharing an hour and location can represent different events. The [dated snapshot](../web/lib/traffic-snapshot.json) is used only on September 15 if the network fails, with a visible offline label. Of 159 reports, 141 have usable positions and 15 lie within 1 km of the illustrated road.

The [map](../web/components/city-map.tsx) projects [Toronto Centreline](https://open.toronto.ca/dataset/toronto-centreline-tcl/) roads and report points at 43.72° N. A point-to-segment calculation finds the shortest approximate distance to the Gardiner. The browser handles selection and filtering locally. The archive receives no trip details. Opening a pin in Google Maps shares its published coordinates.

## Current road times

A separate example under **Trip log → Integrations → Road times** reads the City of Calgary [Travel Times](https://data.calgary.ca/d/aeb8-fh2w) feed. The [adapter](../web/lib/travel.ts) validates current segment estimates, keeps the newest reading per segment and labels a dated backup on failure. These values apply only to Calgary.

## Google Maps

The 17 Ontario examples use public civic addresses. Pan or zoom the map, use **Fit route** to restore the starting view or choose **Expand**. Use **Google Maps** for external directions. A one-way estimate can differ from a fleet plan that includes stops.

### Address search

In **Add trip**, clear **To**, type `301 front st w` in **From**, and choose `290 bremner` in **To**. Pick suggestions with a click, tap or ↓ and Enter. Escape dismisses the list. Selecting both addresses draws the route immediately. **Swap addresses** reverses the route. Editing an endpoint clears the previous estimate. For other public places, type full addresses and press Enter or **Calculate** to confirm the pair.

The [local search](../web/lib/address-search.ts) uses a [compressed index](../web/public/ontario-streets.json.gz) with 537,793 street and civic number combinations in 10,609 street groups from Toronto and Niagara Falls. It excludes unit details and coordinates. Both fields use the same download. Keystrokes stay in the browser. City hall samples and manual entry remain available if the download fails.

Run `python3 scripts/ontario.py` from the project root to rebuild the civic index, street drawing and September 15 backup from public data. Check the source coverage, [licences](../NOTICE.md) and snapshot tests before publishing an update.

### Display and calculation

The [route catalog](../api/src/demo/routes.ts) identifies the 17 sample routes. For all sample and confirmed stops, [TripMap](../web/components/trip-map.tsx) builds a Google Maps directions link with the two addresses, driving mode and `output=embed`. This public viewer can change independently of the Routes API. Use the **Google Maps** link below the map if the frame fails to load. **Save & review** reopens the same map in this tab. A custom route from a CSV or a previous session requires **Show map** before the addresses go to the frame. No current device location, driver ID, name, date, note or mileage is supplied. Embedded maps contact Google directly, so Google can receive ordinary browser and network information. See [terms and privacy](https://cardata-interview.knota.ca/?terms=1).

**Add trip** waits 700 ms after a selection or confirmation before requesting a one-way distance. Rapid changes cancel the pending lookup. The map loads independently and remains usable when the estimate is unavailable. Use only public locations. Both sample and custom estimates use the [Google Routes API](https://developers.google.com/maps/documentation/routes/compute_route_directions). The local [NestJS controller](../api/src/trips/routes.controller.ts) accepts only the two loopback origins on port 3000. The [guest server](../walkthrough/serve.mjs) accepts a sample index via GET or two street addresses in a same-origin JSON POST to `/road-plan/estimate`. The POST requires a matching origin, same-origin fetch metadata and a custom header. A 1,024-byte limit, two-field schema and length and character checks reject extra options and URLs. The guest service keeps no address history. These header checks reduce cross-site requests. They do not authenticate a visitor.

The shared [provider](../api/src/demo/route-provider.ts) sends the key in a header. It requests only distance and duration for a one-way drive with no traffic model, alternatives or intermediate stops. Google Maps can show a different road or time. The form rounds metres to whole kilometres. Check the plan before saving. The trip stores the user-confirmed number. No upstream payload or key is stored with the trip. A reviewer can separately request a comparison without changing any approved amounts.

## Usage and credentials

Each of the two installations reserves at most **500 attempts**. An exclusive file creation consumes a slot before every upstream call, even if it fails. The meter is independent of the database and survives restarts and resets. One request can be in flight per process and at most five may start per minute. There is no automatic budget renewal. Exhaustion, a missing configuration or provider failure leaves manual entry available. The [tests](../api/test/routes.test.ts) cover header handling, validation, a simulated race for the last slot and a missing directory.

This limit applies to the demo. Google measures [Routes Essentials usage](https://developers.google.com/maps/documentation/routes/usage-and-billing) across projects on the billing account. Check the account’s remaining free allowance before enabling another installation. No account-wide budget or quota is changed by this code.

The configured laptop launcher uses an owner-only file `~/.config/milepost/routes.env` (0600) containing one `MILEPOST_GOOGLE_ROUTES_KEY` assignment, plus a separate owner-only `requests` directory (0700). The key should be restricted to the server’s outbound IP and Routes API. The launcher forwards the credential only to the Nest process among application children. The isolated guest deployment uses its own private runtime environment and [meter mount](../infra/compose.walkthrough-routes.yaml). Docker administrators can inspect container settings. Keep secrets and the meter outside the project and ZIP. Never share rendered Compose configuration or request headers.

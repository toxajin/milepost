# Data and asset credits

Milepost is an independent exercise. The people named in the fictional fleet have no implied connection with these trips. No company, public agency or individual endorses the example.

## Niagara Falls and Toronto

The [data preparation script](scripts/ontario.py) groups public civic numbers by street and city for in-browser search. The index contains no unit details, occupants or coordinates.

- City of Niagara Falls [Address Points](https://www.arcgis.com/home/item.html?id=674a3da8e59744a3a9dc89e4d5b3837e). Contains information licensed under the [Open Government Licence – Niagara Falls](https://open.niagarafalls.ca/pages/terms-of-use).
- City of Toronto [One Address Repository](https://open.toronto.ca/dataset/address-points-municipal-toronto-one-address-repository/) and [Toronto Centreline](https://open.toronto.ca/dataset/toronto-centreline-tcl/). The [Toronto map](web/public/toronto.svg) simplifies roads and water features. The lake outline and route are illustrative. Contains information licensed under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/).
- Toronto Police Service [Traffic Collisions](https://www.arcgis.com/home/item.html?id=bc4c72a793014a55a674984ef175a6f3). The [September 15 snapshot](web/lib/traffic-snapshot.json) contains five public fields. The interface filters by date, valid map location and proximity to a sample road. Location and hour are approximate. Contains information licensed under the [Open Government Licence – Ontario](https://www.ontario.ca/page/open-government-licence-ontario).

## City of Calgary

The separate [Travel Times](https://data.calgary.ca/d/aeb8-fh2w) example shows corridor, segment, timestamp and estimated minutes with a [dated backup](web/lib/travel-snapshot.json). Contains information licensed under the [Open Government Licence – City of Calgary](https://data.calgary.ca/stories/s/Open-Calgary-Terms-of-Use/u45n-7awa).

## Other sources

- [Bank of Canada Valet](https://www.bankofcanada.ca/valet/observations/FXUSDCAD/json?recent=30) supplies USD to CAD observations. The browser example identifies the recorded observation separately from the synthetic fallback. [Bank terms](https://www.bankofcanada.ca/terms/)
- Google supplies the interactive [Google Maps directions](https://support.google.com/maps/answer/7101463?hl=en), directions links and optional [Routes estimates](https://developers.google.com/maps/documentation/routes/compute_route_directions). Google content and attribution remain subject to [Google Maps terms](https://www.google.com/help/terms_maps/) and [privacy policy](https://policies.google.com/privacy). The Toronto illustration uses municipal data.
- [DM Sans](https://github.com/google/fonts/tree/main/ofl/dmsans) is served via Fontsource under the SIL Open Font License 1.1. [Lucide](https://lucide.dev/license) supplies the interface icons. Their package notices apply.
- The [Toronto skyline background](web/public/toronto.webp) is AI-generated artwork. It does not depict a recorded trip.

The [lockfile](package-lock.json) identifies the third-party packages used by both workspaces. Each dependency retains its own license. These credits do not grant a separate license to the project source.

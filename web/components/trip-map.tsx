import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, LoaderCircle, Maximize2, Scan, Route } from 'lucide-react';
import { drive, type Estimate } from '../lib/plan';
import {
  isAddressPair,
  addressPairFromLabel,
  addressTitle,
  isItinerary,
  endpoints,
  stops,
  type Itinerary,
  type AddressPair,
} from '../../api/src/demo/routes';
import { directionsFrame } from '../lib/directions';

export function TripMap({
  route,
  showStops = false,
  custom,
}: {
  route: string;
  showStops?: boolean;
  custom?: AddressPair;
}) {
  const [view, setView] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState('');
  const frameKey = route + '-' + view;
  const reveal = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const node = area.current;
    if (!node || !window.ResizeObserver) return;
    let width = node.clientWidth;
    let timer: ReturnType<typeof setTimeout>;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (
          document.fullscreenElement ||
          !node.clientWidth ||
          Math.abs(node.clientWidth - width) < 2
        )
          return;
        width = node.clientWidth;
        setView((v) => v + 1);
      }, 180);
    });
    observer.observe(node);
    return () => {
      clearTimeout(timer);
      if (reveal.current) clearTimeout(reveal.current);
      observer.disconnect();
    };
  }, [route]);
  function fitAfterLoad() {
    // Give the native map room around the driving line once Google has set its
    // initial zoom. The outer box stays fixed. No overlays cover Google's UI.
    if (reveal.current) clearTimeout(reveal.current);
    reveal.current = setTimeout(() => setOpened(frameKey), 500);
  }
  const sample = isItinerary(route) ? route : null;
  const pair = sample ? endpoints(sample) : custom;
  if (!isAddressPair(pair))
    return (
      <div className="unmapped">
        <strong>No public map for this route</strong>
        <p>
          Custom CSV destinations stay private. Use Add trip to plan with public street addresses.
        </p>
      </div>
    );
  const href =
    'https://www.google.com/maps/dir/?' +
    new URLSearchParams({
      api: '1',
      origin: pair.origin,
      destination: pair.destination,
      travelmode: 'driving',
    });
  const { from, to } = sample
    ? stops(sample)
    : {
        from: { name: 'From', address: pair.origin },
        to: { name: 'To', address: pair.destination },
      };
  async function expand() {
    try {
      if (frame.current?.requestFullscreen) {
        await frame.current.requestFullscreen();
        return;
      }
    } catch {
      /* Some mobile browsers only allow video fullscreen. */
    }
    window.open(href, '_blank', 'noopener,noreferrer');
  }
  return (
    <div className="trip-map" data-custom={!!custom} data-direction="padded">
      {showStops && (
        <ol className="building-stops" aria-label="Public stops">
          {[from, to].map((place) => (
            <li key={place.name}>
              <strong>{place.name}</strong>
              <span>{sample ? place.address.replace(', ON, Canada', '') : place.address}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="map-window" ref={area} data-fitted={opened === frameKey}>
        <iframe
          key={frameKey}
          onLoad={fitAfterLoad}
          ref={frame}
          src={directionsFrame(pair)}
          title={'Google Maps · ' + (sample ?? 'Driving directions')}
          referrerPolicy="no-referrer"
          allowFullScreen
        />
      </div>
      <div className="map-caption">
        <button
          type="button"
          onClick={() => setView((v) => v + 1)}
          title="Restore both route markers"
        >
          <Scan /> Fit route
        </button>
        <button type="button" onClick={expand}>
          <Maximize2 /> Expand
        </button>
        <a target="_blank" rel="noreferrer" href={href}>
          Google Maps <ArrowUpRight />
        </a>
      </div>
    </div>
  );
}

export function PlanSource({
  estimate,
  editing = false,
}: {
  estimate: Estimate;
  editing?: boolean;
}) {
  if (estimate.status === 'ok')
    return (
      <span>
        <b className="google-credit">Google Maps</b> · {estimate.km.toFixed(1)} km ·{' '}
        {estimate.minutes} min {editing ? '' : 'one way'}
        <small>Driving estimate without traffic{editing ? ' · Rounded to whole km' : ''}</small>
      </span>
    );
  if (estimate.status === 'loading')
    return (
      <span>
        <LoaderCircle className="spin" /> Calculating the drive…
      </span>
    );
  return (
    <span>
      {estimate.status === 'limit'
        ? 'Route limit reached.'
        : estimate.status === 'disabled'
          ? 'Manual planning.'
          : 'Google Maps unavailable.'}{' '}
      {editing ? 'Enter planned km.' : 'Use the fleet record.'}
    </span>
  );
}

function RouteCheck({ route }: { route: Itinerary | AddressPair }) {
  const [estimate, setEstimate] = useState<Estimate>();
  async function compare() {
    if (estimate?.status === 'loading') return;
    setEstimate({ status: 'loading' });
    setEstimate(await drive(route, AbortSignal.timeout(9500)));
  }
  return (
    <div className="route-result">
      <span className="one-way">
        One-way reference only. Fleet plans can include stops or a return.
      </span>
      {estimate && (
        <div role="status">
          <PlanSource estimate={estimate} />
        </div>
      )}
      {(!estimate || estimate.status === 'unavailable' || estimate.status === 'limit') && (
        <button className="link" type="button" onClick={compare}>
          {estimate ? 'Retry distance check' : 'Check one-way distance with Google Maps'}
        </button>
      )}
      <a href="/?terms=1" target="_blank" rel="noreferrer">
        Terms &amp; privacy
      </a>
    </div>
  );
}
// Never navigate to a route taken from an arbitrary CSV without an explicit
// choice. The Add trip screen passes only endpoints confirmed in this tab.
function AddressMap({
  pair,
  editing,
  confirmed,
}: {
  pair: AddressPair;
  editing: boolean;
  confirmed: boolean;
}) {
  const [requested, setRequested] = useState(false);
  if ((confirmed || requested) && isAddressPair(pair))
    return <TripMap route={addressTitle(pair)} custom={pair} showStops />;
  return (
    <section className="trip-map map-prompt" aria-label="Route preview">
      <Route aria-hidden="true" />
      <strong>{editing ? 'Choose your stops' : 'Preview this drive'}</strong>
      <p>
        {editing
          ? 'Select a suggestion or press Enter to map two public addresses.'
          : 'Showing the route shares the two addresses with Google Maps.'}
      </p>
      {!editing && (
        <button type="button" className="pill" onClick={() => setRequested(true)}>
          Show map <ArrowUpRight />
        </button>
      )}
    </section>
  );
}
export function RoutePanel({
  route,
  editing = false,
  custom,
  confirmed = false,
  history,
}: {
  route: string;
  editing?: boolean;
  custom?: AddressPair;
  confirmed?: boolean;
  history?: () => void;
}) {
  const past = history ? (
    <button type="button" className="history-open link" onClick={history}>
      Toronto traffic history <ArrowUpRight />
    </button>
  ) : null;
  const pair = custom ?? addressPairFromLabel(route);
  if (pair)
    return (
      <div className="route-panel">
        <AddressMap
          key={editing ? 'draft' : route}
          pair={pair}
          editing={editing}
          confirmed={confirmed}
        />
        {!editing && isAddressPair(pair) && <RouteCheck key={route} route={pair} />}
        {past}
      </div>
    );
  return (
    <div className="route-panel">
      <TripMap route={route} showStops />
      {!editing && isItinerary(route) && <RouteCheck key={route} route={route} />}
      {past}
    </div>
  );
}
export function Terms() {
  return (
    <>
      <div className="sheet-head">
        <span>Independent interview demo</span>
        <h2 id="title">Terms &amp; privacy</h2>
      </div>
      <h3>Use synthetic examples only</h3>
      <p>
        The names are playful references to people in tech. All drivers, trips and decisions are
        fictional. No participation or endorsement is implied. Do not enter personal information. No
        payments are issued. Estimates are illustrative. Always verify travel conditions
        independently.
      </p>
      <h3>Trip records</h3>
      <p>
        On the public site, trip edits stay in memory in this tab. On localhost, the private demo
        database stores the records until reset. CSV downloads stay on your device. Hosting and
        network providers may receive normal request metadata such as IP address and browser
        details.
      </p>
      <h3>Maps and road reports</h3>
      <p>
        Address suggestions search civic numbers and streets from the City of Niagara Falls and the
        City of Toronto on this device. Search text stays in this tab. Contains information licensed
        under the{' '}
        <a href="https://open.niagarafalls.ca/pages/terms-of-use" target="_blank" rel="noreferrer">
          Open Government Licence – Niagara Falls
        </a>
        . Contains information licensed under the{' '}
        <a href="https://open.toronto.ca/open-data-licence/" target="_blank" rel="noreferrer">
          Open Government Licence – Toronto
        </a>
        . Selecting stops or confirming addresses displays a Google Maps driving route and requests
        a Google Routes estimate through the server. Google receives the two addresses and may
        process cookies and network information. Saved custom maps reopen in this tab. Imported
        addresses require a separate choice. Use public places only. Milepost leaves driver details,
        mileage and notes out of these requests. Google may suggest a different road. Check the
        planned kilometres before saving. The app stores the plan you confirm. It never records a
        GPS trace or approves a trip automatically.
      </p>
      <p>
        Google Maps is subject to the{' '}
        <a href="https://policies.google.com/terms" rel="noreferrer" target="_blank">
          Google Terms of Service
        </a>
        ,{' '}
        <a href="https://www.google.com/help/terms_maps/" rel="noreferrer" target="_blank">
          Maps terms
        </a>{' '}
        and{' '}
        <a href="https://policies.google.com/privacy" rel="noreferrer" target="_blank">
          Google Privacy Policy
        </a>
        .
      </p>
      <p>
        The traffic map uses the City of Toronto Centreline and public collision reports from the
        Toronto Police Service. Contains information licensed under the{' '}
        <a
          href="https://www.ontario.ca/page/open-government-licence-ontario"
          target="_blank"
          rel="noreferrer"
        >
          Open Government Licence – Ontario
        </a>
        . Locations and times are approximate. Only the selected date is used to query reports.
        Opening a pin in Google Maps shares its public coordinates. The separate Calgary travel
        times example uses the City of Calgary’s public feed. No data provider endorses this demo.
      </p>
    </>
  );
}

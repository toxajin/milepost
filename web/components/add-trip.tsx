import { useState, useEffect } from 'react';
import { ArrowRight, ArrowUpDown, ChevronLeft, ChevronRight, LocateFixed } from 'lucide-react';
import { type Data, isWalkthrough } from '../lib/data';
import {
  addressTitle,
  endpoints,
  featuredRoute,
  isAddressPair,
  namedRoute,
  itineraries,
  type AddressPair,
  type Itinerary,
} from '../../api/src/demo/routes';
import { torontoDay as today } from '../lib/traffic';
import { drive, type Estimate } from '../lib/plan';
import { AddressInput } from './address-input';
import { PlanSource, RoutePanel } from './trip-map';

const selectedStops = { origin: true, destination: true };
const options = (Object.keys(itineraries) as Itinerary[]).sort();
function nextId(data: Data) {
  let id: string;
  do {
    id = 'TR-' + (10000000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 90000000));
  } while (data.trips.some((t) => t.id === id));
  return id;
}

export function AddTrip({
  data,
  save,
  busy,
  preview = false,
}: {
  data: Data;
  save: (file: string, id: string, mappedRoute?: string) => void;
  busy: boolean;
  preview?: boolean;
}) {
  const [pair, setPair] = useState<AddressPair>(() => endpoints(featuredRoute));
  // Search text is a draft until the user chooses a result or confirms the pair.
  const [selected, setSelected] = useState(selectedStops);
  const clean = { origin: pair.origin.trim(), destination: pair.destination.trim() };
  const complete = isAddressPair(clean);
  const confirmed = complete && selected.origin && selected.destination;
  const sample = confirmed ? namedRoute(clean) : undefined;
  const route = sample || addressTitle(clean);
  const [person, setPerson] = useState('Lisa Su');
  const [day, setDay] = useState(() => (preview ? '2026-09-15' : today()));
  const dateOK = day >= '2000-01-01' && day <= today();
  const [plan, setPlan] = useState(preview ? '130' : '');
  const [km, setKm] = useState(preview ? '147' : '');
  const [estimate, setEstimate] = useState<Estimate>({ status: preview ? 'disabled' : 'loading' });
  const [revision, setRevision] = useState(0);
  // A quick pass through the route picker should only spend a call on the last choice.
  useEffect(() => {
    if (preview || !confirmed) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const result = await drive(
        sample ?? clean,
        AbortSignal.any([controller.signal, AbortSignal.timeout(9500)]),
      );
      if (controller.signal.aborted) return;
      setEstimate(result);
      if (result.status === 'ok') setPlan(String(result.whole));
    }, 700);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [route, revision, preview, confirmed]);
  const [id] = useState(() => nextId(data));
  const delta = Number(km) - Number(plan);
  const valid =
    complete &&
    estimate.status !== 'loading' &&
    [km, plan].every((s) => Number.isInteger(Number(s)) && Number(s) > 0 && Number(s) <= 2500);
  const names = [...new Set(data.drivers.map((p) => p.name))].sort();
  function change(value: Itinerary) {
    if (!value || sample === value) return;
    setSelected(selectedStops);
    setPair(endpoints(value));
    setPlan('');
    setKm('');
    setEstimate({ status: 'loading' });
  }
  function cycle(dir: number) {
    change(
      options[((sample ? options.indexOf(sample) : 0) + dir + options.length) % options.length],
    );
  }
  function edit(next: AddressPair, chosen: typeof selectedStops) {
    if (
      confirmed &&
      chosen.origin &&
      chosen.destination &&
      next.origin === pair.origin &&
      next.destination === pair.destination
    )
      return;
    const ready = chosen.origin && chosen.destination && isAddressPair(next);
    setPair(next);
    setSelected(chosen);
    setEstimate({ status: ready ? 'loading' : 'disabled' });
    setPlan('');
  }
  function check() {
    if (!complete || preview || estimate.status === 'loading') return;
    setSelected(selectedStops);
    setEstimate({ status: 'loading' });
    setPlan('');
    setRevision((v) => v + 1);
  }
  return (
    <form
      className="map-layout"
      onSubmit={(e) => {
        e.preventDefault();
        if (preview || !valid || !dateOK || busy || !names.includes(person)) return;
        save(
          data.sample.split('\n')[0] +
            '\n' +
            [
              id,
              1,
              day,
              person,
              '"' + route.replaceAll('"', '""') + '"',
              Number(plan),
              Number(km),
            ].join(','),
          id,
          confirmed && !sample ? route : undefined,
        );
      }}
    >
      <div className="trip-editor">
        <div className="sheet-head">
          <span>
            {isWalkthrough
              ? 'Fictional drivers · Refresh to reset'
              : 'Fictional drivers · Saved to local trip log'}
          </span>
          <h2 id="title">Add a trip</h2>
          <p>
            {preview
              ? 'Original fleet report · Niagara Falls to Toronto'
              : 'Search Niagara Falls or Toronto, or enter a public address.'}
          </p>
        </div>
        <div className="address-box">
          <div className="address-fields">
            {(['origin', 'destination'] as const).map((field, i) => (
              <AddressInput
                key={field}
                label={i ? 'To' : 'From'}
                value={pair[field]}
                change={(value, picked = false) =>
                  edit({ ...pair, [field]: value }, { ...selected, [field]: picked })
                }
                calculate={() => {
                  if (!confirmed) check();
                }}
                preview={preview}
              />
            ))}
            <button
              type="button"
              aria-label="Swap addresses"
              title="Swap addresses"
              onClick={() =>
                edit(
                  { origin: pair.destination, destination: pair.origin },
                  { origin: selected.destination, destination: selected.origin },
                )
              }
            >
              <ArrowUpDown />
            </button>
          </div>
          {!confirmed && (
            <div className="calculate-row">
              <small>
                {complete
                  ? 'Press Enter to use both addresses in Google Maps.'
                  : 'Enter two different public addresses with city and province.'}
              </small>
              <button
                type="button"
                className="pill"
                disabled={!complete || estimate.status === 'loading'}
                onClick={check}
              >
                <LocateFixed />
                Calculate
              </button>
            </div>
          )}
        </div>
        <div className="route-selection">
          <button type="button" aria-label="Previous route" onClick={() => cycle(-1)}>
            <ChevronLeft />
          </button>
          <select
            id="itinerary"
            aria-label="Sample route"
            value={sample ?? ''}
            onChange={(e) => change(e.target.value as Itinerary)}
          >
            {!sample && (
              <option value="" disabled>
                Try a sample route
              </option>
            )}
            {options.map((s) => (
              <option value={s} key={s}>
                {s.replace(' to ', ' → ')}
              </option>
            ))}
          </select>
          <button type="button" aria-label="Next route" onClick={() => cycle(1)}>
            <ChevronRight />
          </button>
        </div>
        <div className="input-pair">
          <label>
            Driver
            <select value={person} onChange={(e) => setPerson(e.target.value)}>
              {names.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            Trip date
            <input
              type="date"
              aria-label="Trip date"
              aria-invalid={!dateOK}
              aria-describedby={dateOK ? undefined : 'date-error'}
              min="2000-01-01"
              max={today()}
              value={day}
              required
              onChange={(e) => setDay(e.target.value)}
            />
            {!dateOK && (
              <small id="date-error" className="date-error" role="alert">
                Choose a date from Jan 1, 2000 through today.
              </small>
            )}
          </label>
        </div>
        <div className="input-pair" data-stop="distance">
          <label>
            Planned km
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max="2500"
              required
              step="1"
              value={plan}
              disabled={estimate.status === 'loading'}
              placeholder={estimate.status === 'loading' ? 'Calculating…' : 'Enter km'}
              onChange={(e) => setPlan(e.target.value)}
            />
          </label>
          <label>
            Reported km
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max="2500"
              required
              step="1"
              value={km}
              placeholder="Enter km"
              onChange={(e) => setKm(e.target.value)}
            />
          </label>
        </div>
        <div className="plan-line" role="status">
          {preview ? (
            <span>Original plan from the sample CSV</span>
          ) : !confirmed ? (
            <span>You can also enter planned km manually.</span>
          ) : (
            <PlanSource estimate={estimate} editing />
          )}
          {estimate.status === 'ok' && Number(plan) !== estimate.whole && (
            <button type="button" onClick={() => setPlan(String(estimate.whole))}>
              Use {estimate.whole} km
            </button>
          )}
          {(estimate.status === 'unavailable' || estimate.status === 'limit') && (
            <button type="button" onClick={check}>
              Retry
            </button>
          )}
        </div>
        <div className="variance-readout" role="status">
          <strong>
            {valid
              ? delta === 0
                ? 'On plan'
                : Math.abs(delta) + ' km ' + (delta > 0 ? 'over' : 'under') + ' plan'
              : !km
                ? 'How far did the driver travel?'
                : !plan
                  ? 'Enter the planned distance'
                  : 'Enter 1–2,500 whole kilometres'}
          </strong>
          {valid && (
            <p>
              {Math.abs(delta) * 10 > Number(plan)
                ? 'More than 10% difference. Add a review note before approval.'
                : 'Within the 10% tolerance.'}{' '}
              {data.drivers.filter((d) => d.name === person).length > 1
                ? 'Two drivers match this name.'
                : ''}
            </p>
          )}
        </div>
      </div>
      <RoutePanel route={route} editing custom={sample ? undefined : clean} confirmed={confirmed} />
      <div className="sheet-foot">
        <p>
          Use public places and fictional driver data only.{' '}
          <a href="/?terms=1" target="_blank" rel="noreferrer">
            Terms &amp; privacy
          </a>
        </p>
        <button className="pill" type="submit" disabled={preview || !valid || !dateOK || busy}>
          Save &amp; review <ArrowRight />
        </button>
      </div>
    </form>
  );
}

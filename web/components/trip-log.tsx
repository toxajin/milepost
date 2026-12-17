import { isWalkthrough } from '../lib/data';
import { useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ArrowUpRight, Download, Search, X } from 'lucide-react';
import {
  type Trip,
  type Data,
  type State,
  labels,
  cash,
  date,
  key,
  exportTrips,
} from '../lib/data';
import { type Panel, reason, route, sum, totalKm } from '../lib/workflow';

const sortFields = { day: 'Route / Date', reported: 'Distance', amount: 'Est. CAD' } as const;
type SortField = keyof typeof sortFields;
const fields = Object.keys(sortFields) as SortField[];

export function Log({
  add,
  data,
  driver,
  clearDriver,
  details,
  finance,
  disabled,
}: {
  add: () => void;
  data: Data;
  driver: string;
  clearDriver: () => void;
  details: (t: Trip) => void;
  finance: () => void;
  disabled: boolean;
}) {
  const [filter, setFilter] = useState<State | 'all'>('all');
  const [search, setSearch] = useState('');
  const [column, setColumn] = useState<'priority' | SortField>('priority');
  const [asc, setAsc] = useState(false);
  const who = data.drivers.find((p) => p.id === driver);
  const found = data.trips.filter(
    (t) =>
      (!driver || t.driverId === driver) &&
      key([t.name, t.route, t.id, t.driverId].join(' ')).includes(key(search)),
  );
  const priority = { review: 0, ready: 1, approved: 2 };
  const shown = found
    .filter((t) => filter === 'all' || t.state === filter)
    .sort((a, b) => {
      if (column === 'priority')
        return (
          priority[a.state] - priority[b.state] ||
          (['TR-1815', 'TR-1810'].includes(a.id) ? -1 : 0) -
            (['TR-1815', 'TR-1810'].includes(b.id) ? -1 : 0)
        );
      return (
        (asc ? 1 : -1) * (column === 'day' ? a.day.localeCompare(b.day) : a[column] - b[column])
      );
    });
  const reset = () => {
    setFilter('all');
    setSearch('');
    clearDriver();
    setColumn('priority');
  };
  function sortedHeading(name: SortField) {
    const active = column === name;
    const Icon = !active ? ArrowUpDown : asc ? ArrowUp : ArrowDown;
    return (
      <th
        key={name}
        scope="col"
        aria-sort={active ? (asc ? 'ascending' : 'descending') : undefined}
      >
        <button
          type="button"
          onClick={() => {
            setColumn(active && asc ? 'priority' : name);
            setAsc(active && !asc);
          }}
        >
          <span>{sortFields[name]}</span>
          <Icon aria-hidden="true" />
        </button>
      </th>
    );
  }
  return (
    <section aria-label="Trip log" className="trip-log">
      <div className="section-head">
        <h2>{who ? who.name : 'Trip log'}</h2>
        {who ? (
          <button className="link" onClick={reset}>
            {who.team} · {who.id} <X />
          </button>
        ) : (
          <p aria-live="polite">
            {shown.length} {shown.length === 1 ? 'fictional trip' : 'fictional trips'} <b>·</b>{' '}
            {totalKm(shown)} km <b>·</b> {sum(shown)} CAD estimated
          </p>
        )}
        <button className="pill add-row" onClick={add} disabled={disabled}>
          Add trip <ArrowUpRight />
        </button>
        <button className="link export" onClick={finance}>
          Finance export <ArrowUpRight />
        </button>
        <button
          disabled={!shown.length}
          className="link export-log"
          onClick={() => exportTrips(shown)}
          aria-label="Export visible rows"
        >
          Export view <Download />
        </button>
      </div>
      <div className="filters">
        <div data-stop="queue" className="tabs" role="group" aria-label="Filter trips">
          {(Object.keys(labels) as (keyof typeof labels)[]).map((f) => (
            <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {labels[f]}{' '}
              <span>{f === 'all' ? found.length : found.filter((t) => t.state === f).length}</span>
            </button>
          ))}
        </div>
        <div className="search-row">
          <label className="search">
            <Search />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search trips"
              placeholder="Search trips or drivers"
            />
            {search && (
              <button aria-label="Clear search" onClick={() => setSearch('')}>
                <X />
              </button>
            )}
          </label>
          <label className="phone-order">
            <ArrowUpDown aria-hidden="true" />
            <select
              aria-label="Sort trips"
              value={column === 'priority' ? 'priority' : column + (asc ? '-asc' : '-desc')}
              onChange={(event) => {
                const [field, order] = event.target.value.split('-');
                setColumn(field as typeof column);
                setAsc(order === 'asc');
              }}
            >
              <option value="priority">Priority</option>
              <option value="day-desc">Newest</option>
              <option value="day-asc">Oldest</option>
              <option value="reported-desc">Most km</option>
              <option value="reported-asc">Least km</option>
              <option value="amount-desc">Most CAD</option>
              <option value="amount-asc">Least CAD</option>
            </select>
          </label>
        </div>
      </div>
      <table aria-label="Mileage reports">
        <colgroup>
          <col />
          <col />
          <col />
          <col />
          <col />
          <col />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Driver / Trip ID</th>
            {fields.map(sortedHeading)}
            <th scope="col">Review status</th>
            <th scope="col">
              <span className="sr">Action</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {shown.map((t) => (
            <tr key={t.id} onClick={() => !disabled && details(t)}>
              <td>
                <strong>{t.name}</strong>
                <small>
                  {t.id}
                  {t.driverId ? ' · ' + t.driverId : ''}
                </small>
              </td>
              <td>
                {route(t)}
                <small>{date(t.day, true)}</small>
              </td>
              <td>
                {t.reported} km<small>{t.planned} planned</small>
              </td>
              <td>{cash(t.amount)}</td>
              <td>
                <span className={'status ' + t.state}>{reason(t)}</span>
              </td>
              <td>
                <button
                  disabled={disabled}
                  className={'review-link ' + t.state}
                  aria-label={'Review ' + t.id + ' ' + t.name}
                  onClick={(e) => {
                    e.stopPropagation();
                    details(t);
                  }}
                >
                  {t.state === 'approved' ? 'View' : 'Review'} <ArrowUpRight />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!shown.length && (
        <div className="empty">
          <h3>No matching trips</h3>
          <button className="link" onClick={reset}>
            Show all trips <ArrowUpRight />
          </button>
        </div>
      )}
    </section>
  );
}

export function Drivers({ data, select }: { data: Data; select: (id: string) => void }) {
  const unresolved = data.trips.filter((t) => !t.driverId);
  return (
    <section>
      <div className="section-head">
        <h2>By driver</h2>
        <p>Fictional drivers · {unresolved.length} trips awaiting a match are excluded.</p>
      </div>
      {data.drivers.map((d) => {
        const trips = data.trips.filter((t) => t.driverId === d.id);
        const approved = trips.filter((t) => t.state === 'approved');
        return (
          <button className="driver-row" key={d.id} onClick={() => select(d.id)}>
            <span>
              <strong>{d.name}</strong>
              <small>
                {d.team} · {d.id}
              </small>
            </span>
            <span>
              {trips.length} trips<small>{totalKm(trips)} km</small>
            </span>
            <span>
              {sum(trips)}
              <small>Estimated CAD</small>
            </span>
            <span>
              {sum(approved)}
              <small>Approved CAD</small>
            </span>
            <span className="link">
              View trips <ArrowUpRight />
            </span>
          </button>
        );
      })}
    </section>
  );
}

export function Activity({
  data,
  details,
  tools,
}: {
  data: Data;
  details: (t: Trip) => void;
  tools: () => void;
}) {
  return (
    <section>
      <div className="section-head" data-stop="audit">
        <h2>Audit log</h2>
        <button className="link export" onClick={tools}>
          MCP tools <ArrowUpRight />
        </button>
      </div>

      {data.events.map((e) => {
        const trip = data.trips.find((t) => t.id === e.tripId);
        return (
          <div key={e.id} className="event">
            <time dateTime={e.at}>
              {new Date(e.at).toLocaleString('en-CA', {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
              })}
            </time>
            <div>
              <h3>{e.title}</h3>
              <p>{e.detail}</p>
            </div>
            {trip && (
              <button className="link" onClick={() => details(trip)}>
                View trip <ArrowUpRight />
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}

export function Integrations({ data, open }: { data: Data; open: (p: Panel) => void }) {
  return (
    <section>
      <div className="section-head">
        <h2>Data sources</h2>
      </div>
      <div className="event">
        <span>01</span>
        <div>
          <h3>Toronto collision archive</h3>
          <p>Replay collisions across Toronto or along the Gardiner Expressway.</p>
        </div>
        <button className="link" onClick={() => open('history')}>
          Traffic history <ArrowUpRight />
        </button>
      </div>
      <div className="event">
        <span>02</span>
        <div>
          <h3>City of Calgary · Travel Times</h3>
          <p>Explore a separate live feed for Calgary roads and exits.</p>
        </div>
        <button className="link" onClick={() => open('times')}>
          Road times <ArrowUpRight />
        </button>
      </div>
      <div className="event">
        <span>03</span>
        <div>
          <h3>Bank of Canada</h3>
          <p>
            1 USD = {(data.rate.units / 10000).toFixed(4)} CAD · {date(data.rate.day, true)} ·{' '}
            {data.rate.source === 'valet'
              ? 'Valet FXUSDCAD'
              : data.rate.source === 'recorded'
                ? 'Recorded observation'
                : 'Seeded fallback'}
          </p>
        </div>
        <button className="link" onClick={() => open('rate')}>
          Manage rate <ArrowUpRight />
        </button>
      </div>
      <div className="event" data-stop="sources">
        <span>04</span>
        <div>
          <h3>MCP tools</h3>
          <p>
            {isWalkthrough
              ? 'Preview read-only MCP responses locally in this tab.'
              : 'Read the fleet summary, list flags or explain a trip through a read-only server.'}
          </p>
        </div>
        <button className="link" onClick={() => open('mcp')}>
          MCP tools <ArrowUpRight />
        </button>
      </div>
      <div className="event">
        <span>05</span>
        <div>
          <h3>Google Maps</h3>
          <p>
            Enter two street addresses and compare Google’s driving estimate with the driver’s
            mileage.
          </p>
        </div>
        <button className="link" onClick={() => open('add')}>
          Try a route <ArrowUpRight />
        </button>
      </div>
    </section>
  );
}

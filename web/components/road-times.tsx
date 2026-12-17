import { useState, useEffect, useRef } from 'react';
import {
  ArrowUpRight,
  RotateCw,
  Search,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowUpDown,
} from 'lucide-react';
import { readTimes, stored, timestamp, roadText, TIMES_DATA, type Reading } from '../lib/travel';
const CITY_TERMS = 'https://data.calgary.ca/stories/s/Open-Calgary-Terms-of-Use/u45n-7awa';

function useTimes(active = true) {
  const [rows, setRows] = useState<Reading[]>([]);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(true);
  const [n, refresh] = useState(0);
  useEffect(() => {
    if (!active) return;
    let alive = true;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7200);
    setBusy(true);
    readTimes(ctrl.signal)
      .then((data) => {
        if (alive) {
          setRows(data);
          setError(false);
        }
      })
      .catch(() => {
        if (alive) setError(true);
      })
      .finally(() => {
        if (alive) setBusy(false);
        clearTimeout(timer);
      });
    return () => {
      alive = false;
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [n, active]);
  return {
    rows: rows.length ? rows : error ? stored : [],
    label: busy
      ? 'Checking City of Calgary…'
      : error
        ? rows.length
          ? 'Refresh failed · Last result'
          : 'Offline · Saved city data'
        : 'City of Calgary',
    busy,
    retry: () => refresh((n) => n + 1),
  };
}
const directions = { NB: 'North', SB: 'South', EB: 'East', WB: 'West' } as const;
function directionOf(r: Reading) {
  const key = r.segment.slice(0, 2) as keyof typeof directions;
  return directions[key] || '';
}
function Segment({ row, stamp, peak }: { row: Reading; stamp: string; peak: number }) {
  const direction = directionOf(row);
  const Icon =
    direction === 'North'
      ? ArrowUp
      : direction === 'South'
        ? ArrowDown
        : direction === 'East'
          ? ArrowRight
          : ArrowLeft;
  const [from, to] = roadText(row).section.split(' → ');
  return (
    <tr className="road-row">
      <td className="road-name">
        {row.corridor}
        {row.stamp !== stamp && <time dateTime={row.stamp}>{timestamp(row.stamp)}</time>}
      </td>
      <td className="bearing">
        <span>
          {direction && <Icon />}
          {direction || '—'}
        </span>
      </td>
      <td className="stop-from">{from || row.segment}</td>
      <td className="stop-to">
        {to && <ArrowRight aria-hidden="true" />}
        {to || '—'}
      </td>
      <td className="duration">
        <div>
          <meter aria-hidden="true" min="0" max={peak} value={row.minutes} />
          <strong>
            {row.minutes}
            <small> min</small>
          </strong>
        </div>
      </td>
    </tr>
  );
}
export function TravelTimes() {
  const { rows, label, retry, busy } = useTimes();
  const [corridor, select] = useState('');
  const [direction, setDirection] = useState('');
  const [filter, search] = useState('');
  const [sort, setSort] = useState<null | 'asc' | 'desc'>(null);
  const table = useRef<HTMLDivElement>(null);
  const stamp = rows.reduce((latest, r) => (r.stamp > latest ? r.stamp : latest), '');
  const filtered = rows.filter(
    (r) =>
      (!corridor || r.corridor === corridor) &&
      (!direction || directionOf(r) === direction) &&
      (r.corridor + ' ' + roadText(r).heading + ' ' + r.segment)
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
  );
  if (sort) filtered.sort((a, b) => (sort === 'asc' ? 1 : -1) * (a.minutes - b.minutes));
  else
    filtered.sort(
      (a, b) => a.corridor.localeCompare(b.corridor) || a.segment.localeCompare(b.segment),
    );
  const peak = Math.max(...rows.map((r) => r.minutes), 1);
  const SortIcon = sort === 'asc' ? ArrowUp : sort === 'desc' ? ArrowDown : ArrowUpDown;
  useEffect(() => {
    if (table.current) table.current.scrollTop = 0;
  }, [filter, corridor, direction, sort]);
  function reset() {
    select('');
    setDirection('');
    search('');
    setSort(null);
  }
  return (
    <>
      <header className="times-title">
        <div>
          <span className="times-source" data-city={label === 'City of Calgary'}>
            {label}
          </span>
          <h2 id="title">
            Road times
            <i />
          </h2>
        </div>
        <div className="times-fresh">
          {stamp && (
            <span>
              Updated <time dateTime={stamp}>{timestamp(stamp)} MT</time>
            </span>
          )}
          <button type="button" className="link" disabled={busy} onClick={retry}>
            Refresh <RotateCw className={busy ? 'spin' : ''} />
          </button>
        </div>
      </header>
      <div className="time-controls" data-stop="times">
        <label className="times-search">
          <Search />
          <input
            type="search"
            aria-label="Search road segments"
            placeholder="Search roads or exits"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label="Road corridor"
          value={corridor}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">All roads</option>
          {[...new Set(rows.map((r) => r.corridor))].sort().map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <select
          aria-label="Direction"
          value={direction}
          onChange={(e) => setDirection(e.target.value)}
        >
          <option value="">All directions</option>
          {Object.values(directions)
            .filter((name) => rows.some((r) => directionOf(r) === name))
            .map((name) => (
              <option key={name}>{name}</option>
            ))}
        </select>
      </div>
      <div className="times-info">
        <span role="status">
          {filtered.length} {filtered.length === 1 ? 'section' : 'sections'} · Current estimates
          between exits
        </span>
        {(filter || corridor || direction || sort) && (
          <button type="button" onClick={reset}>
            Clear all
          </button>
        )}
      </div>
      <div className="time-scroll" ref={table} tabIndex={0} role="region" aria-label="Travel times">
        <table className="times-data" aria-label="Travel times by road section">
          <thead>
            <tr>
              <th scope="col">Road</th>
              <th scope="col">Direction</th>
              <th scope="col">From</th>
              <th scope="col">To</th>
              <th
                scope="col"
                aria-sort={sort === 'asc' ? 'ascending' : sort === 'desc' ? 'descending' : 'none'}
              >
                <button type="button" onClick={() => setSort(sort === 'desc' ? 'asc' : 'desc')}>
                  Drive time
                  <SortIcon />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <Segment key={row.segment} row={row} peak={peak} stamp={stamp} />
            ))}
          </tbody>
        </table>
        {!filtered.length && (
          <p>{busy ? 'Checking travel times…' : 'No matches. Try a different street or road.'}</p>
        )}
      </div>
      <div className="time-attribution">
        <a href={TIMES_DATA} target="_blank" rel="noreferrer">
          City of Calgary · Travel Times <ArrowUpRight />
        </a>
        <a href={CITY_TERMS} target="_blank" rel="noreferrer">
          Open Government Licence – City of Calgary <ArrowUpRight />
        </a>
      </div>
    </>
  );
}

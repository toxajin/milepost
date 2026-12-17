import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCw,
} from 'lucide-react';
import { CityMap } from './city-map';
import {
  archiveDate,
  archiveStart,
  archiveEnd,
  CITY_DATA,
  CITY_TERMS,
  clock,
  exampleDay,
  localDate,
  type WindowName,
} from '../lib/traffic';
import type { TrafficState } from '../lib/use-traffic';

export function TrafficHistory({
  state,
  review,
  back,
  tripDay,
  corridorTrip,
}: {
  state: TrafficState;
  tripDay?: string;
  corridorTrip: boolean;
  review: () => void;
  back?: () => void;
}) {
  const {
    feed,
    chosen,
    period,
    radius,
    reports,
    loading,
    error,
    select,
    setPeriod,
    setRadius,
    refresh,
  } = state;
  const [focus, setFocus] = useState(0);
  const [playing, play] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const lastDay = period === 'latest',
    example = period === 'trip';
  const date = lastDay ? archiveEnd : example ? exampleDay : period;
  const anchor = tripDay && tripDay !== exampleDay && archiveDate(tripDay) ? tripDay : 'trip';
  const outOfRange = !!tripDay && !archiveDate(tripDay);
  const ordered = [...reports].reverse();
  const index = ordered.findIndex((r) => r.key === chosen?.key);
  const change = (period: WindowName, km = radius) => {
    play(false);
    setFocus(0);
    select('');
    setRadius(km);
    setPeriod(period);
  };
  function choose(value: string) {
    if (archiveDate(value)) change(value === exampleDay ? 'trip' : value);
  }
  function shift(days: number) {
    choose(new Date(Date.parse(date + 'T12:00:00Z') + days * 86400000).toISOString().slice(0, 10));
  }
  function pick(id: string) {
    play(false);
    select(id);
    setFocus((v) => v + 1);
  }
  function playback() {
    if (playing) {
      play(false);
      return;
    }
    if (ordered.length < 2) return;
    select(ordered[0].key);
    setFocus(0);
    play(true);
  }
  const next = ordered[index + 1]?.key;
  useEffect(() => {
    if (!playing) return;
    if (!next) {
      play(false);
      return;
    }
    const t = setTimeout(() => select(next), 1500);
    return () => clearTimeout(t);
  }, [playing, next, select]);
  useEffect(() => {
    const box = list.current;
    const row = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box && row) box.scrollTop = row.offsetTop - box.clientHeight / 2 + row.clientHeight / 2;
  }, [chosen?.key, period]);
  const source = error
    ? feed?.checked
      ? 'Refresh failed · Last result'
      : feed
        ? 'Offline · Saved reports'
        : 'Archive unavailable'
    : loading || !feed
      ? 'Checking city archive…'
      : feed.partial
        ? feed.omitted
          ? 'Toronto Police Service · ' + feed.omitted + ' reports excluded from map'
          : 'Toronto Police Service · Partial results'
        : 'Toronto Police Service';
  return (
    <div className="history-view">
      <div className="history-title">
        <div>
          <span className="times-source" data-city={!error && !!feed && !loading}>
            {source}
          </span>
          <h2 id="traffic-title">
            Traffic history
            <i />
          </h2>
        </div>
      </div>
      <p>
        {outOfRange
          ? 'Toronto records are available through Sep 30, 2026. The map opens on the Sep 15 example.'
          : !corridorTrip || !radius
            ? 'Showing all Toronto collisions with a mapped location. The trip has no GPS trace.'
            : 'Replay collision reports along the Gardiner Expressway on the Toronto leg of the drive.'}
      </p>
      <div className="history-filters">
        <div className="day-choice">
          <button
            aria-label="Previous day"
            onClick={() => shift(-1)}
            disabled={date <= archiveStart}
          >
            <ChevronLeft />
          </button>
          <input
            type="date"
            aria-label="Incident date"
            min={archiveStart}
            max={archiveEnd}
            value={date}
            onChange={(e) => choose(e.target.value)}
          />
          <button aria-label="Next day" onClick={() => shift(1)} disabled={date >= archiveEnd}>
            <ChevronRight />
          </button>
        </div>
        <div className="history-modes">
          <button
            disabled={outOfRange}
            aria-pressed={period === anchor && !outOfRange}
            onClick={() => change(anchor, corridorTrip ? 1 : 0)}
          >
            Trip day
          </button>
          <button aria-pressed={lastDay} onClick={() => change('latest')}>
            Sep 30
          </button>
        </div>
        <select
          aria-label="Map area"
          disabled={!corridorTrip}
          value={radius}
          onChange={(e) => change(period, Number(e.target.value))}
        >
          <option value="0">All Toronto</option>
          {corridorTrip &&
            [0.5, 1, 2, 5].map((km) => (
              <option key={km} value={km}>
                Within {km} km of Gardiner
              </option>
            ))}
        </select>
        <button
          className="history-refresh"
          disabled={loading}
          onClick={() => {
            play(false);
            refresh();
          }}
          aria-label="Refresh traffic reports"
        >
          <RotateCw className={loading ? 'spin' : ''} />
        </button>
      </div>
      <section className="history-grid">
        <div className="history-left">
          <div className="history-map" data-stop="history" data-playing={playing}>
            <CityMap state={state} pick={pick} focus={focus} explore />
            <div className="history-key">
              <span />
              {radius ? 'Gardiner · Hwy 427 → Downtown' : 'Toronto · Citywide'}
            </div>
          </div>
          <div className="history-player">
            <button
              type="button"
              disabled={ordered.length < 2}
              aria-label={playing ? 'Pause replay' : 'Replay incidents'}
              className="history-play"
              onClick={playback}
            >
              {playing ? <Pause /> : <Play />}
              {playing ? 'Pause' : 'Replay'}
            </button>
            <input
              type="range"
              min={0}
              max={Math.max(1, ordered.length - 1)}
              value={Math.max(0, index)}
              aria-label="Incident timeline"
              disabled={ordered.length < 2}
              aria-valuetext={chosen ? clock(chosen.at) + ' ' + chosen.label : 'No reports'}
              onChange={(e) => pick(ordered[Number(e.target.value)].key)}
            />
            <strong>{chosen ? clock(chosen.at) : '—'}</strong>
          </div>
        </div>
        <div className="history-right">
          <div className="history-count" aria-live="polite">
            <h3>
              {feed
                ? reports.length + (reports.length === 1 ? ' report' : ' reports')
                : loading
                  ? 'Loading…'
                  : error
                    ? 'No data'
                    : 'Checking…'}
            </h3>
            <span>Toronto · ET</span>
          </div>
          <div className="history-list" ref={list}>
            {ordered.map((r, i) => (
              <button key={r.key} aria-pressed={chosen?.key === r.key} onClick={() => pick(r.key)}>
                <time dateTime={new Date(r.at).toISOString()}>
                  {lastDay && <small>{localDate(r.at)}</small>}
                  {clock(r.at)}
                </time>
                <span>
                  <strong>{r.category}</strong>
                  <small>{r.label}</small>
                </span>
              </button>
            ))}
            {!ordered.length && (
              <p>
                {loading || (!error && !feed)
                  ? 'Finding public records…'
                  : error && !feed
                    ? 'Couldn’t load this date. Retry or choose another day.'
                    : radius
                      ? 'No reports in this area. Try All Toronto or a different date.'
                      : 'No archived reports for this day. City records may have gaps.'}
              </p>
            )}
          </div>
          {chosen && (
            <div className="history-selected" aria-live="polite">
              <strong>{chosen.label}</strong>
              <span>
                {chosen.category} · {clock(chosen.at)}{' '}
                {radius
                  ? ' · ' +
                    (chosen.km < 0.05
                      ? 'Near corridor'
                      : chosen.km.toFixed(1) + ' km from corridor')
                  : ''}
              </span>
              <a
                className="link"
                target="_blank"
                rel="noreferrer"
                href={
                  'https://www.google.com/maps/search/?api=1&query=' + chosen.lat + ',' + chosen.lon
                }
              >
                See pin in Google Maps <ArrowUpRight />
              </a>
            </div>
          )}
        </div>
      </section>
      <div className="history-foot">
        <div>
          <p>
            Approximate locations and hours. Reports cannot establish a driver’s route or speed.
          </p>
          <small>
            <a href={CITY_DATA} target="_blank" rel="noreferrer">
              Toronto Police Service · Traffic Collisions
            </a>{' '}
            ·{' '}
            <a href={CITY_TERMS} target="_blank" rel="noreferrer">
              Ontario licence
            </a>
            {' · '}
            <a href="https://open.toronto.ca/open-data-licence/" target="_blank" rel="noreferrer">
              Toronto basemap licence
            </a>
          </small>
        </div>
        {back ? (
          <button className="pill" onClick={back}>
            Back to trip <ArrowRight />
          </button>
        ) : example && radius > 0 ? (
          <button className="pill" onClick={review}>
            Review evidence <ArrowRight />
          </button>
        ) : (
          <button className="link" onClick={() => change('trip', 1)}>
            See Niagara Falls example <ArrowRight />
          </button>
        )}
      </div>
    </div>
  );
}

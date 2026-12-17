import { ArrowRight, ArrowUpRight, RotateCw } from 'lucide-react';
import { featuredRoute } from '../../api/src/demo/routes';
import { type Trip } from '../lib/data';
import { CITY_DATA, CITY_TERMS, clock, localDate, feedUrl } from '../lib/traffic';
import { type TrafficState } from '../lib/use-traffic';

function status(state: TrafficState) {
  if (state.error)
    return state.feed?.checked
      ? 'Refresh failed · Last result'
      : state.feed
        ? 'Offline · Saved reports'
        : 'Feed unavailable';
  if (state.loading || !state.feed) return 'Checking city records…';
  return state.feed.partial ? 'Partial city data' : 'Toronto Police Service';
}

export function TrafficEvidence({
  state,
  trip,
  review,
  preview,
}: {
  state: TrafficState;
  trip?: Trip;
  review: (trip: Trip) => void;
  preview: () => void;
}) {
  const { feed, reports, period, chosen, error, loading, refresh, setPeriod } = state;
  const tripDay = period === 'trip';
  const original = trip?.id === 'TR-1814' && trip.version === 1 && !!trip.dispatch;
  const corrected =
    trip?.version === 2 &&
    trip.name === 'Lisa Su' &&
    trip.route === featuredRoute &&
    trip.reported === 147 &&
    trip.planned === 146 &&
    trip.day === '2026-09-15';
  const title = tripDay ? 'Check the detour' : 'Collision reports';
  return (
    <>
      <div className="evidence-grid">
        <div className="evidence-context">
          <div className="sheet-head">
            <span>
              {tripDay ? 'TR-1814 · Sep 15, 2026 · Original fleet CSV' : 'Toronto · Sep 30, 2026'}
            </span>
            <h2 id="title">{error && !feed ? 'Feed unavailable' : title}</h2>
            <p>
              {tripDay
                ? 'Niagara Falls City Hall → Toronto City Hall'
                : 'Collision reports near Toronto’s Gardiner Expressway.'}
            </p>
          </div>
          {tripDay && (
            <div className="figures" data-stop="evidence">
              <div>
                Planned<strong>130 km</strong>
              </div>
              <div>
                Reported<strong>147 km</strong>
              </div>
              <div>
                Difference<strong>+17 km</strong>
              </div>
            </div>
          )}
          {tripDay && (
            <div className="source-record">
              <span>{corrected ? 'Fleet CSV · Revision 2' : 'Synthetic dispatch record'}</span>
              <strong>
                {corrected
                  ? 'The provider corrected the plan to 146 km. The gap is now 1 km.'
                  : 'Dispatch confirmed an extra stop in Burlington that added 17 km.'}
              </strong>
            </div>
          )}
          <h3>{tripDay ? 'What can we verify?' : 'What changed?'}</h3>
          <p>
            {tripDay &&
              'A nearby incident cannot prove a detour. The CSV has no GPS trace or departure time. '}
            {feed?.checked
              ? (error ? 'Last successful check' : 'Toronto Police Service data checked') +
                ' at ' +
                new Date(feed.checked).toLocaleTimeString('en-CA', {
                  timeZone: 'America/Toronto',
                  hour: 'numeric',
                  minute: '2-digit',
                }) +
                ' ET. ' +
                (feed.partial ? 'Partial results. ' : '')
              : error && feed
                ? 'Using saved trip-day reports.'
                : ''}
          </p>
        </div>
        <div className="evidence-list">
          <h3>
            {feed
              ? reports.length + ' nearby ' + (reports.length === 1 ? 'report' : 'reports')
              : status(state)}
          </h3>
          {feed && (
            <>
              <p>Within {state.radius} km of the Gardiner · Toronto time</p>
              <ul className="city-reports" tabIndex={0} aria-label="Incidents near the route">
                {reports.map((r) => (
                  <li key={r.key} data-chosen={r.key === chosen?.key}>
                    <time dateTime={new Date(r.at).toISOString()}>
                      {!tripDay && localDate(r.at) + ' '}
                      {clock(r.at)}
                    </time>
                    <a
                      target="_blank"
                      rel="noreferrer"
                      href={
                        'https://www.google.com/maps/search/?api=1&query=' + r.lat + ',' + r.lon
                      }
                    >
                      <span>
                        <strong>{r.category}</strong>
                        <span>{r.label}</span>
                      </span>{' '}
                      <ArrowUpRight />
                    </a>
                    <small>{r.km < 0.05 ? 'Nearby' : r.km.toFixed(1) + ' km'}</small>
                  </li>
                ))}
              </ul>
              {!reports.length && <p>No matching records. The city archive may be incomplete.</p>}
            </>
          )}
        </div>
        <div className="actions">
          <a className="link" target="_blank" rel="noreferrer" href={feedUrl(period)}>
            View city data <ArrowUpRight />
          </a>
          <button className="link" onClick={refresh} disabled={loading}>
            Refresh <RotateCw />
          </button>
        </div>
        <p className="credits">
          <a href={CITY_DATA} target="_blank" rel="noreferrer">
            Toronto Police Service · Traffic Collisions
          </a>
          . Contains information licensed under the{' '}
          <a href={CITY_TERMS} target="_blank" rel="noreferrer">
            Open Government Licence – Ontario
          </a>
          .
        </p>
      </div>
      <div className="sheet-foot">
        {tripDay ? (
          <>
            <button className="link" onClick={preview}>
              See CSV correction <ArrowUpRight />
            </button>
            {(original || corrected) && trip && (
              <button className="pill" onClick={() => review(trip)}>
                {trip.state === 'approved' ? 'View approval' : 'Review trip'} <ArrowRight />
              </button>
            )}
          </>
        ) : (
          <button className="pill" onClick={() => setPeriod('trip')}>
            Check trip day <ArrowRight />
          </button>
        )}
      </div>
    </>
  );
}

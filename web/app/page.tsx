'use client';

import { useState, useEffect, useRef } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleAlert,
  LoaderCircle,
  RotateCw,
  X,
} from 'lucide-react';
import { fitDialog } from '../lib/fit-dialog';
import { useDashboard } from '../lib/use-dashboard';
import { Trip, api, cash, date, isWalkthrough } from '../lib/data';
import { workflow, Run, Panel, View, sum } from '../lib/workflow';
import { Activity, Drivers, Integrations, Log } from '../components/trip-log';
import { Architecture, Guide, Inspect, ImportPanel, Mcp, Rate } from '../components/panels';
import { Review } from '../components/trip-review';
import { GuidedDemo } from '../components/guided-demo';
import { Finance } from '../components/finance-export';
import { useTraffic } from '../lib/use-traffic';
import { TrafficEvidence } from '../components/traffic-evidence';
import { TravelTimes } from '../components/road-times';
import { AddTrip } from '../components/add-trip';
import { RoutePanel, Terms } from '../components/trip-map';
import { TrafficHistory } from '../components/traffic-history';
import { InterfaceTour, stops } from '../components/interface-tour';
import { featuredRoute } from '../../api/src/demo/routes';
import { archiveDate, exampleDay } from '../lib/traffic';
import { Landing } from '../components/landing';

const nav: View[] = ['Mileage review', 'Drivers', 'Activity', 'Integrations'];
const home = nav[0];
function Wordmark() {
  return (
    <svg
      viewBox="0 0 164 42"
      className="mark"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.8"
    >
      <path d="M2 31V17a7.7 7.7 0 0 1 15.4 0v14M17.4 17a7.7 7.7 0 0 1 15.4 0v14M40 9v22M47.2 1v30M55.5 21h19a10 10 0 1 0-2.6 6M81 41V20a10 10 0 1 1 3 7.1" />
      <path d="M40 1v4M127 20a10 10 0 1 1 0-.1ZM146 12c-4.8-4.4-14.2-3.3-14.2 2.8 0 7.6 14.4 3.2 14.4 10.5 0 5.8-10.5 6.7-15.4 2.1M154 2v20q0 8 9 8M149 10h14" />
    </svg>
  );
}

export default function Page() {
  const [tour, setTour] = useState<number | null>(null);
  const [paused, setPaused] = useState<number | null>(null);
  const [historyTrip, setHistoryTrip] = useState(false);
  const [reviewer, setReviewer] = useState('Guest');
  const [guided, setGuided] = useState(false);
  const [landing, setLanding] = useState(true);
  const [routed, setRouted] = useState(false);
  useEffect(() => {
    const route = () => {
      setTour(null);
      setPaused(null);
      setHistoryTrip(false);
      const query = new URLSearchParams(location.search);
      setGuided(query.get('guide') === '1');
      setLanding(!query.has('log') && !query.has('guide'));
      setPanel(query.has('terms') ? 'terms' : null);
      setRouted(true);
    };
    route();
    window.addEventListener('popstate', route);
    return () => window.removeEventListener('popstate', route);
  }, []);
  function guide(on: boolean) {
    setTour(null);
    setPaused(null);
    history.pushState(null, '', on ? '/?guide=1' : '/?log=1');
    setLanding(false);
    setGuided(on);
    go(home);
    if (!on) {
      setDecision('');
      setRun(undefined);
      reload().catch((e) => setError(e.message));
    }
  }
  const [view, setView] = useState<View>(home);
  const [panel, setPanel] = useState<Panel>(null);
  const [trip, setTrip] = useState<Trip>();
  const [driver, setDriver] = useState('');
  const [csv, setCsv] = useState('');
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [decision, setDecision] = useState('');
  const [run, setRun] = useState<Run>();
  const [replayed, setReplayed] = useState(false);
  // Only reopen addresses already mapped by this tab, never an arbitrary import
  // or a later revision of that trip with different endpoints.
  const mappedTrips = useRef(new Map<string, string>());
  const modal = useRef<HTMLDialogElement>(null);
  const section = useRef<HTMLDivElement>(null);
  const [logKey, setLogKey] = useState(0);
  const { data, reload } = useDashboard(busy || !!panel, setError);
  const traffic = useTraffic(routed && (panel === 'history' || panel === 'traffic') && !guided);
  function showHistory(from?: Trip, wide = false) {
    // The query contains one calendar interval. It never contains a trip ID,
    // address, name or device location. Only the illustrated route has a buffer.
    const day = from?.day;
    traffic.setPeriod(day && day !== exampleDay && archiveDate(day) ? day : 'trip');
    traffic.setRadius(wide || (from && from.route !== featuredRoute) ? 0 : 1);
    traffic.select('');
    setHistoryTrip(!!from);
    open('history');
  }
  function moveTour(index: number) {
    if (!data || busy) return;
    const step = stops[index];
    setTour(index);
    setPaused(null);
    setHistoryTrip(false);
    setLanding(!!step.landing);
    go(step.view ?? home);
    if (step.panel === 'trip') {
      const sample = data.trips.find((row) => row.id === 'TR-1815') ?? data.trips[0];
      if (sample) details(sample);
    } else if (step.panel === 'history') showHistory();
    else if (step.panel) open(step.panel, step.panel === 'import' ? data.sample : '');
  }
  function endTour(here = false) {
    setPaused(here ? tour : null);
    setTour(null);
    if (!here) {
      setLanding(true);
      go(home);
    }
    const url = here && !landing ? '/?log=1' : '/';
    if (location.pathname + location.search !== url) history.pushState(null, '', url);
    if (!here)
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>('[data-tour-launch]')?.focus(),
      );
  }
  const resume =
    paused !== null ? (
      <button className="resume-tour" onClick={() => moveTour(paused)} disabled={busy}>
        Resume tour · {paused + 1}/{stops.length} <ArrowRight />
      </button>
    ) : null;
  function closeSheet() {
    if (busy) return;
    if (panel === 'history' && historyTrip) {
      setHistoryTrip(false);
      open('trip');
      return;
    }
    open(null);
  }
  function workspace() {
    history.pushState(null, '', '/?log=1');
    setLanding(false);
    go(home);
  }
  function overview() {
    history.pushState(null, '', '/');
    setLanding(true);
    go(home);
  }
  useEffect(() => {
    if (isWalkthrough && new URLSearchParams(location.search).has('architecture')) {
      setPanel('architecture');
      history.replaceState(null, '', '/');
    }
  }, []);
  function changeProfile() {
    act(async () => {
      const profile = await api(reviewer === 'Guest' ? 'profile/in' : 'profile/out', {});
      setReviewer(profile.reviewer);
      await reload();
      open(null);
    });
  }
  useEffect(() => {
    const el = modal.current;
    if (!panel) {
      el?.close();
      return;
    }
    if (!el?.open) el?.showModal();
    if (el) {
      el.scrollTop = 0;
      el.querySelector<HTMLElement>('#title')?.focus({ preventScroll: true });
      return fitDialog(el);
    }
  }, [panel, trip, !!data]);
  function open(next: Panel, initial = '') {
    setError('');
    setPanel(next);
    setCsv(initial);
    setMenu(false);
  }
  function go(v: View, id = '') {
    setView(v);
    setDriver(id);
    open(null);
    setLogKey((k) => k + 1);
    window.scrollTo(0, 0);
    if (id) requestAnimationFrame(() => section.current?.scrollIntoView());
  }
  function details(t: Trip) {
    setTrip(t);
    open('trip');
  }
  async function act(task: () => Promise<void>) {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  }
  function job(type: Run['type'], file = '', addedId = '', mappedRoute?: string) {
    if (landing && !addedId) workspace();
    act(async () => {
      let http = 0;
      const { id } = await api(
        'jobs/' + type,
        type === 'import' ? { csv: file } : {},
        (code) => (http = code),
      );
      const current = {
        id,
        type,
        http,
        sample: type === 'import' && file.trim() === data?.sample.trim(),
        state: 'queued',
      };
      setDecision('');
      setRun(current);
      if (landing && addedId) workspace();
      go(type === 'import' ? home : 'Integrations');
      for (let i = 0; i < 90; i++) {
        const result: Run = await api('jobs/' + id);
        setRun({ ...current, ...result });
        if (result.state === 'completed') {
          const latest = await reload();
          if (addedId) {
            const saved = latest.trips.find((t) => t.id === addedId);
            if (
              !saved ||
              !result.result?.decisions?.some((d) => d.id === addedId && d.outcome === 'new')
            )
              throw Error('No trip was added. Check the import result before retrying.');
            if (mappedRoute && saved.route === mappedRoute)
              mappedTrips.current.set(addedId, mappedRoute);
            details(saved);
          }
          if (current.sample) setReplayed(result.result?.unchanged === 3);
          return;
        }
        if (result.state === 'failed')
          throw Error(result.cause || 'Job failed. The previous data is still available.');
        await new Promise((r) => setTimeout(r, 360));
      }
      throw Error(
        'This job is taking longer than expected. Check Activity before submitting again.',
      );
    });
  }
  function decide(t: Trip, driverId: string, note: string) {
    act(async () => {
      const reopening = t.state === 'approved';
      await api('trips/' + t.id, {
        action: reopening ? 'reopen' : 'approve',
        driverId,
        note,
        change: t.change,
      });
      const refreshed = await reload();
      const saved = refreshed.trips.find((row) => row.id === t.id);
      setDecision(
        t.id +
          ' · ' +
          t.name +
          (reopening ? ' reopened' : ' approved for ' + cash(saved?.amount ?? t.amount) + ' CAD'),
      );
      if (landing) workspace();
      else open(null);
      window.scrollTo(0, 0);
    });
  }
  if (!data)
    return (
      <main className="loading">
        {error ? (
          <>
            <p>{error}</p>
            <button className="pill" onClick={() => location.reload()}>
              Retry
            </button>
          </>
        ) : (
          <>
            <LoaderCircle className="spin" /> Loading mileage reports…
          </>
        )}
      </main>
    );
  if (guided)
    return (
      <GuidedDemo data={data} reload={reload} logo={<Wordmark />} leave={() => guide(false)} />
    );
  const { trips, rate } = data;
  const sample = () => job('import', data.sample);
  const { next, match, variance, flags } = workflow(data, replayed);
  const approval = sum(trips.filter((t) => t.state === 'approved'));
  const step = {
    import: {
      text: 'Import two new trips and a correction from the fleet provider.',
      action: 'Import sample trips',
      fn: sample,
    },
    match: {
      text: 'Two drivers share the name Sam Altman. Check dispatch to approve the right trip.',
      action: 'Match Sam Altman',
      fn: () => match && details(match),
    },
    variance: {
      text: 'Ada reported 41 km less than planned. Check the reason and record it.',
      action: 'Review Ada Lovelace',
      fn: () => variance && details(variance),
    },
    replay: {
      text: 'Run the same report again to check for duplicate trips and protect approvals.',
      action: 'Replay import',
      fn: sample,
    },
    finish: {
      text: flags.length
        ? 'Replay complete. Check the remaining flags or inspect the import.'
        : 'Every matched trip has been reviewed. Check the audit log for your decisions.',
      action: flags.length ? 'Review ' + flags[0].id : 'View activity',
      fn: () => (flags.length ? details(flags[0]) : go('Activity')),
    },
  }[next];
  const title =
    view === 'Drivers' ? 'Driver totals' : view === 'Activity' ? 'Review activity' : 'Integrations';
  const message =
    view === 'Drivers'
      ? 'Select a driver to see their trips and reimbursement estimates.'
      : view === 'Activity'
        ? 'See which trips changed, who was matched and why.'
        : 'Calculate a drive, replay Toronto collisions or inspect fleet records.';
  const failure = (
    <div className="issue" role="alert">
      <CircleAlert />
      <p>{error}</p>
      <button
        className="link"
        onClick={() => {
          open(null);
          reload().catch((e) => setError(e.message));
        }}
      >
        Reload trips <RotateCw />
      </button>
    </div>
  );
  return (
    <>
      {landing ? (
        <Landing
          add={() => open('add')}
          terms={() => open('terms')}
          logo={<Wordmark />}
          workspace={workspace}
          tour={() => moveTour(0)}
          explain={() => open('architecture')}
          history={() => showHistory()}
        />
      ) : (
        <>
          <a className="skip" href="#workspace">
            Skip to workspace
          </a>
          <header className="mast compact">
            <div className="wrap">
              <div className="top">
                <button aria-label="Milepost home" onClick={overview}>
                  <Wordmark />
                </button>
                <nav aria-label="Main" className={menu ? 'visible' : ''}>
                  {nav.map((v) => (
                    <button
                      key={v}
                      onClick={() => go(v)}
                      aria-current={v === view ? 'page' : undefined}
                    >
                      {v}
                    </button>
                  ))}
                  <button className="phone-guide" onClick={() => open('architecture')}>
                    How it works
                  </button>
                  <button className="phone-guide" onClick={() => open('guide')}>
                    Demo guide
                  </button>
                </nav>
                <div className="right">
                  {isWalkthrough && (
                    <button className="profile-link" onClick={() => open('profile')}>
                      {reviewer === 'Guest' ? 'Sign in' : 'Jordan E.'}
                    </button>
                  )}
                  <button className="guide" onClick={() => open('architecture')}>
                    How it works
                  </button>
                  <button
                    className="pill light csv-button"
                    onClick={() => open('import')}
                    disabled={busy}
                  >
                    Import CSV <ArrowUpRight />
                  </button>
                  <button
                    className="toggle"
                    aria-label={menu ? 'Close navigation' : 'Open navigation'}
                    aria-expanded={menu}
                    onClick={() => setMenu(!menu)}
                  >
                    {menu ? <X /> : <span />}
                  </button>
                </div>
              </div>
              {view !== home && (
                <div className="intro">
                  <h1>
                    {title}
                    <i />
                  </h1>
                  <p>{message}</p>
                </div>
              )}
            </div>
          </header>
          <main className="wrap" id="workspace" ref={section}>
            {error && !panel && failure}
            {decision && view !== 'Activity' && (
              <div role="status" className="notice">
                <Check />
                <span>{decision}</span>
                <button className="link" onClick={() => go('Activity')}>
                  View audit log <ArrowUpRight />
                </button>
                <button aria-label="Dismiss decision" onClick={() => setDecision('')}>
                  <X />
                </button>
              </div>
            )}
            {run && (
              <div role="status" aria-label="Latest run" className="notice toast">
                {run.state === 'completed' ? (
                  <Check />
                ) : run.state === 'failed' ? (
                  <CircleAlert />
                ) : (
                  <LoaderCircle className="spin" />
                )}
                <span>
                  {run.type === 'import' ? 'Import' : 'FX sync'} #{run.id} {run.state}{' '}
                  {run.result && (
                    <>
                      {' '}
                      · <strong>{run.result.message}</strong>
                      {run.sample && run.result.unchanged === 3 ? ' · No duplicates' : ''}
                    </>
                  )}
                </span>
                <button className="link" onClick={() => open('inspect')}>
                  Job details <ArrowUpRight />
                </button>
                <button
                  aria-label="Dismiss result"
                  disabled={busy}
                  onClick={() => setRun(undefined)}
                >
                  <X />
                </button>
              </div>
            )}
            {view === home &&
              !driver &&
              run?.sample &&
              run.type === 'import' &&
              run.state === 'completed' && (
                <div className="suggestion">
                  <p>{step.text}</p>
                  <button disabled={busy} className="link" onClick={step.fn}>
                    {step.action} <ArrowRight />
                  </button>
                </div>
              )}
            {view === home && (
              <Log
                add={() => open('add')}
                key={logKey}
                data={data}
                driver={driver}
                clearDriver={() => setDriver('')}
                details={details}
                finance={() => open('finance')}
                disabled={busy}
              />
            )}
            {view === 'Drivers' && <Drivers data={data} select={(id) => go(home, id)} />}
            {view === 'Activity' && (
              <Activity data={data} details={details} tools={() => open('mcp')} />
            )}
            {view === 'Integrations' && (
              <Integrations
                data={data}
                open={(p) => (p === 'history' ? showHistory(undefined, true) : open(p))}
              />
            )}
            <div className="totals">
              <span>
                {date(trips.at(-1)!.day)} – {date(trips[0].day, true)} · Fleet approved{' '}
                <strong>{approval} CAD</strong>
              </span>
              <button className="link" onClick={() => open('rate')}>
                {rate.source === 'valet'
                  ? 'Bank of Canada'
                  : rate.source === 'recorded'
                    ? 'Recorded FX'
                    : 'Seeded FX'}{' '}
                · {(rate.units / 10000).toFixed(4)} CAD/USD <ArrowUpRight />
              </button>
            </div>
          </main>
          <footer>
            <div className="wrap">
              <Wordmark />
              <p>
                {isWalkthrough
                  ? 'Fictional trips · Refresh to reset · No payments'
                  : 'Independent interview demo · Synthetic trips · No payments'}
                <br />
                Milepost has no affiliation with Cardata.
              </p>
              <button className="link" onClick={() => moveTour(0)}>
                Take a tour <ArrowUpRight />
              </button>
            </div>
          </footer>
        </>
      )}
      {!panel && resume}
      <dialog
        className={
          panel === 'history'
            ? 'times-dialog history-dialog'
            : panel === 'add' || panel === 'trip'
              ? 'mapped'
              : panel === 'traffic'
                ? 'reports-dialog'
                : panel === 'times'
                  ? 'times-dialog'
                  : panel === 'finance'
                    ? 'finance-dialog'
                    : ''
        }
        aria-labelledby={panel === 'history' ? 'traffic-title' : 'title'}
        ref={modal}
        onCancel={(e) => {
          e.preventDefault();
          closeSheet();
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) closeSheet();
        }}
      >
        <div className="sheet">
          {panel && resume}
          <button className="close" aria-label="Close" onClick={closeSheet} disabled={busy}>
            <X />
          </button>
          {error && failure}
          {isWalkthrough && panel === 'profile' && (
            <>
              <div className="sheet-head">
                <span>Optional · Demo account</span>
                <h2 id="title">{reviewer === 'Guest' ? 'Sign in as a reviewer' : reviewer}</h2>
                <p>
                  Use a fictional reviewer to sign decisions in Activity. All features also work as
                  a guest.
                </p>
              </div>
              <h3>
                {reviewer === 'Guest' ? 'Jordan Ellis · Fleet reviewer' : 'Signed in for this demo'}
              </h3>
              <p>
                This simulates a sign-in inside this tab. No password or personal information is
                collected. Refresh to start fresh.
              </p>
              <div className="actions">
                <button className="pill" onClick={changeProfile}>
                  {reviewer === 'Guest' ? 'Use demo account' : 'Sign out'} <ArrowRight />
                </button>
                <button className="link" onClick={() => open(null)}>
                  {reviewer === 'Guest' ? 'Continue as guest' : 'Back to trips'}
                </button>
              </div>
            </>
          )}
          {panel === 'traffic' && (
            <TrafficEvidence
              state={traffic}
              trip={trips.find((t) => t.id === 'TR-1814')}
              review={details}
              preview={() => open('import', data.sample)}
            />
          )}
          {panel === 'history' && (
            <TrafficHistory
              state={traffic}
              tripDay={historyTrip ? trip?.day : undefined}
              corridorTrip={!historyTrip || trip?.route === featuredRoute}
              review={() => open('traffic')}
              back={historyTrip ? closeSheet : undefined}
            />
          )}
          {panel === 'terms' && <Terms />}
          {panel === 'times' && <TravelTimes />}
          {panel === 'add' && (
            <AddTrip
              key={tour === null ? 'entry' : 'preview'}
              preview={tour !== null}
              data={data}
              busy={busy}
              save={(file, id, mappedRoute) => job('import', file, id, mappedRoute)}
            />
          )}
          {panel === 'finance' && <Finance trips={trips} />}
          {(panel === 'trip' || (panel === 'history' && historyTrip)) && trip && (
            <div className="map-layout reviewing" hidden={panel === 'history'}>
              <div className="trip-approval">
                <Review
                  key={trip.id}
                  data={data}
                  trip={trip}
                  busy={busy}
                  save={(driverId, note) => decide(trip, driverId, note)}
                  importFile={() => open('import')}
                />
              </div>
              <RoutePanel
                key={trip.id}
                route={trip.route}
                confirmed={mappedTrips.current.get(trip.id) === trip.route}
                history={() => showHistory(trip)}
              />
            </div>
          )}
          {panel === 'guide' && (
            <Guide
              data={data}
              replayed={replayed}
              show={open}
              inspect={run?.type === 'import'}
              review={details}
              run={sample}
              busy={busy}
            />
          )}
          {panel === 'architecture' && (
            <Architecture
              practice={() => guide(true)}
              show={open}
              run={run}
              start={sample}
              busy={busy}
            />
          )}
          {panel === 'inspect' && run && (
            <Inspect
              run={run}
              openTrip={(id) => {
                const t = trips.find((t) => t.id === id);
                if (t) details(t);
              }}
              activity={() => go('Activity')}
            />
          )}
          {panel === 'import' && (
            <ImportPanel
              data={data}
              busy={busy}
              initial={csv}
              submit={(csv) => job('import', csv)}
            />
          )}
          {panel === 'mcp' && <Mcp data={data} />}
          {panel === 'rate' && <Rate rate={rate} busy={busy} sync={() => job('rates')} />}
        </div>
      </dialog>
      {tour !== null && (
        <InterfaceTour
          key={tour}
          index={tour}
          move={moveTour}
          exit={() => endTour()}
          stay={() => endTour(true)}
          practice={() => guide(true)}
        />
      )}
    </>
  );
}

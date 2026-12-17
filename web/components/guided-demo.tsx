import { useState, useRef, useEffect, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, X, LoaderCircle } from 'lucide-react';
import { api, isWalkthrough, type Data, type Trip, cash, downloadFinance } from '../lib/data';
import { type Run, sum } from '../lib/workflow';
import { TripMap } from './trip-map';
import { Review } from './trip-review';

const steps = ['Import', 'Match driver', 'Verify distance', 'Replay', 'Results'];
const approved = (data: Data) => data.trips.filter((t) => t.state === 'approved');
type Comparison = { before: Data; after: Data; jobs: Run[] };

// Reuse the dashboard transport. The React-only build substitutes in-memory jobs.
async function submit(csv: string): Promise<Run> {
  let http = 0;
  const { id } = await api('jobs/import', { csv }, (status) => (http = status));
  for (let n = 0; n < 80; n++) {
    const job = await api('jobs/' + id);
    if (job.state === 'failed') throw Error(job.cause || 'Import failed.');
    if (job.state === 'completed') return { ...job, id, http, type: 'import', sample: true };
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw Error('The worker is still busy. Check the trip log before retrying.');
}

function Results({ comparison: c }: { comparison: Comparison }) {
  const approvals = approved(c.before);
  const frozen = approvals.every((t) =>
    c.after.trips.some(
      (a) =>
        a.id === t.id &&
        a.state === 'approved' &&
        a.driverId === t.driverId &&
        a.amount === t.amount,
    ),
  );
  const unique = new Set(c.after.trips.map((t) => t.id)).size;
  const unchanged = c.jobs.every((job) => job.result?.unchanged === 3);
  const verified =
    frozen && unchanged && unique === c.before.trips.length && unique === c.after.trips.length;
  return (
    <div className="proof">
      <h2>{verified ? 'Zero duplicates.' : 'Check the changes.'}</h2>
      <p>
        {verified
          ? 'Two jobs completed. All ' + approvals.length + ' approved estimates stayed locked.'
          : 'At least one trip changed. Inspect the job details and review the log.'}
      </p>
      <div className="proof-line">
        <span>Before</span>
        <span>After two runs</span>
      </div>
      <div className="proof-line large">
        <strong>{c.before.trips.length} trips</strong>
        <ArrowRight />
        <strong>{c.after.trips.length} trips</strong>
      </div>
      <div className="proof-line">
        <span>{sum(approvals)}</span>
        <span>{sum(approved(c.after))} CAD approved</span>
      </div>
      <div className="outcomes">
        {c.jobs.map((job) => (
          <div key={job.id}>
            <Check /> Job #{job.id}
            <strong>{job.result?.message}</strong>
            <small>
              {job.endedAt && job.startedAt ? Math.max(0, job.endedAt - job.startedAt) + ' ms' : ''}
            </small>
          </div>
        ))}
      </div>
    </div>
  );
}
export function GuidedDemo({
  data,
  reload,
  leave,
  logo,
}: {
  data: Data;
  reload: () => Promise<Data>;
  leave: () => void;
  logo: ReactNode;
}) {
  const [step, setStep] = useState(0);
  const [furthest, setFurthest] = useState(0);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<Run>();
  const [comparison, setComparison] = useState<Comparison>();
  const [inspect, setInspect] = useState(false);
  const gate = useRef(false);
  const inspection = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (inspect) inspection.current?.showModal();
    else inspection.current?.close();
  }, [inspect]);
  const duplicateTrip = data.trips.find((t) => t.id === 'TR-1815');
  const varianceTrip = data.trips.find((t) => t.id === 'TR-1810');
  const trip = step === 1 ? duplicateTrip : step === 2 ? varianceTrip : undefined;
  const subjects = [duplicateTrip, varianceTrip].filter((t): t is Trip => !!t);
  const existing = subjects.filter((t) => t.state === 'approved');
  const ready = subjects.length === 2 && subjects.every((t) => t.dispatch);
  function jump(n: number) {
    setStep(n);
    setFurthest((v) => Math.max(v, n));
    setError('');
    window.scrollTo(0, 0);
  }
  async function perform(label: string, fn: () => Promise<void>) {
    if (gate.current) return;
    gate.current = true;
    setBusy(label);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Check the connection and try again.');
    } finally {
      setBusy('');
      gate.current = false;
    }
  }
  function load() {
    perform('Importing trips…', async () => {
      const result = await submit(data.sample);
      setReceipt(result);
      await reload();
      jump(1);
    });
  }
  function save(t: Trip, driverId: string, note: string) {
    perform('Recording approval…', async () => {
      await api('trips/' + t.id, { action: 'approve', change: t.change, driverId, note });
      await reload();
      jump(step + 1);
    });
  }
  function race() {
    perform('Running two imports…', async () => {
      const before = await reload();
      const runs = await Promise.allSettled([submit(before.sample), submit(before.sample)]);
      const after = await reload();
      const jobs = runs.map((r) => {
        if (r.status === 'rejected') throw r.reason;
        return r.value;
      });
      setComparison({ before, after, jobs });
      jump(4);
    });
  }
  const titles = [
    'A new fleet CSV.',
    'Two drivers. One name.',
    'Where did 41 km go?',
    'Run it twice.',
    'Two jobs. One result.',
  ];
  const lines = [
    'The fleet corrected the Niagara Falls to Toronto trip and sent two new trips. Match driver IDs and test whether another delivery creates duplicates.',
    'Read the sample dispatch record. Choose the matching team and approve the trip.',
    'Compare the distances. Use the dispatch note to explain the shorter route, then approve it.',
    isWalkthrough
      ? 'Run the file twice in this tab. Watch what happens to your approvals.'
      : 'Send two copies of the same CSV at once. Watch what happens to your approvals.',
    'Check both job receipts. Export only approved trips to finance, with driver IDs and locked CAD estimates.',
  ];
  const jobList = step === 4 ? comparison?.jobs : receipt ? [receipt] : [];
  return (
    <div className="guided">
      <div className="tour-top">
        <button onClick={leave} disabled={!!busy} aria-label="Milepost home">
          {logo}
        </button>
        <div className="tour-steps">
          {steps.map((s, i) => (
            <button
              key={s}
              disabled={i > furthest || !!busy}
              aria-current={i === step ? 'step' : undefined}
              onClick={() => jump(i)}
            >
              {i < furthest ? <Check /> : '0' + (i + 1)} <span>{s}</span>
            </button>
          ))}
        </div>
        <button onClick={leave} disabled={!!busy}>
          Exit demo <X />
        </button>
      </div>
      <main className="tour-grid">
        <section className="story">
          <div key={step} className="scene">
            <small>
              {isWalkthrough && 'Browser demo · '}Step {step + 1} of 5 &nbsp; / &nbsp; {steps[step]}
            </small>
            <h1>
              {titles[step].replace(/\.$/, '')}
              {step !== 2 && <i />}
            </h1>
            <p>
              {trip?.state === 'approved'
                ? 'This approval is already saved. Continue to the next step.'
                : lines[step]}
            </p>
            {trip && trip.dispatch && <TripMap route={trip.route} />}
            {step === 1 && receipt && (
              <button className="link receipt" onClick={() => setInspect(true)}>
                Job #{receipt.id} · {receipt.result?.message} <ArrowUpRight />
              </button>
            )}
            {step === 2 && duplicateTrip && (
              <p className="previous">
                <Check /> Sam Altman · {cash(duplicateTrip.amount)} CAD approved
              </p>
            )}
          </div>
          <div className="story-foot">
            {step > 0 ? (
              <button disabled={!!busy} onClick={() => jump(step - 1)}>
                <ArrowLeft /> Back
              </button>
            ) : (
              <span>Independent demo · Fictional trips</span>
            )}
            <a
              className="link"
              href={isWalkthrough ? '/?architecture=1' : '/code-map.html'}
              target="_blank"
              rel="noreferrer"
            >
              {isWalkthrough ? 'How it works' : 'Code map'} <ArrowUpRight />
            </a>
          </div>
        </section>
        <section className="task" aria-label="Current step">
          <div className="paper" key={step} data-reviewing={trip || busy ? true : undefined}>
            {error && (
              <p className="issue" role="alert">
                {error}
              </p>
            )}
            {!ready ? (
              <>
                <h2>Sample changed</h2>
                <p>
                  Custom data replaced a guided trip.{' '}
                  {isWalkthrough
                    ? 'Refresh to restore the examples.'
                    : 'Check it in the trip log or restart the synthetic workspace with the local reset command.'}
                </p>
                <button className="pill" onClick={leave}>
                  Open trip log <ArrowRight />
                </button>
              </>
            ) : step === 0 ? (
              <>
                <small>Sample route report · 3 rows</small>
                <h2>Ready to import</h2>
                <p>
                  {isWalkthrough ? 'Your browser checks' : 'Watch the worker check'} trip IDs and
                  versions against {data.trips.length} saved trips.
                </p>
                <div className="file-rows">
                  {data.sample
                    .trim()
                    .split('\n')
                    .slice(1)
                    .map((line) => {
                      const [id, v, , name, route, , reported] = line.split(',');
                      const saved = data.trips.find((t) => t.id === id);
                      return (
                        <div key={id}>
                          <div>
                            <strong>{name}</strong>
                            <small>
                              {id} · {route.replace(' to ', ' → ')}
                            </small>
                          </div>
                          <div>
                            <strong>{reported} km</strong>
                            <small>
                              {!saved
                                ? 'New trip'
                                : saved.version === Number(v)
                                  ? 'On file'
                                  : saved.state === 'approved'
                                    ? 'Locked'
                                    : 'Correction'}
                            </small>
                          </div>
                        </div>
                      );
                    })}
                </div>
                <button className="pill" disabled={!!busy} onClick={load}>
                  Import sample trips <ArrowRight />
                </button>
              </>
            ) : trip ? (
              trip.state === 'approved' ? (
                <>
                  <small>{trip.id} · Already approved</small>
                  <h2>{trip.name}</h2>
                  <p>
                    {trip.driverId} · {trip.reported} km · {cash(trip.amount)} CAD
                  </p>
                  <p>{trip.note || trip.dispatch?.text}</p>
                  <button className="pill" onClick={() => jump(step + 1)}>
                    Continue <ArrowRight />
                  </button>
                </>
              ) : (
                <Review
                  trip={trip}
                  data={data}
                  save={(id, note) => save(trip, id, note)}
                  busy={!!busy}
                  importFile={leave}
                />
              )
            ) : step === 3 ? (
              <>
                <small>
                  {isWalkthrough
                    ? 'Replay test · 2 browser imports'
                    : 'Replay test · 2 simultaneous imports'}
                </small>
                <h2>{sum(existing)} protected</h2>
                <p>
                  Your two decisions are saved. Replaying this report should leave both amounts
                  unchanged.
                </p>
                <div className="file-rows">
                  {existing.map((t) => (
                    <div key={t.id}>
                      <div>
                        <strong>{t.name}</strong>
                        <small>
                          {t.id} · {t.driverId}
                        </small>
                      </div>
                      <strong>{cash(t.amount)} CAD</strong>
                    </div>
                  ))}
                </div>
                <button className="pill" disabled={!!busy} onClick={race}>
                  Run two imports <ArrowRight />
                </button>
              </>
            ) : (
              comparison && (
                <>
                  <Results comparison={comparison} />
                  <div className="actions">
                    <button
                      className="pill"
                      onClick={() => downloadFinance(comparison.after.trips)}
                    >
                      Download approved CSV <ArrowRight />
                    </button>
                    <button className="link" onClick={() => setInspect(true)}>
                      Inspect both jobs <ArrowUpRight />
                    </button>
                    <button className="link" onClick={leave}>
                      Open trip log <ArrowRight />
                    </button>
                  </div>
                </>
              )
            )}
            {busy && (
              <div className="progress" role="status">
                <LoaderCircle className="spin" />
                {busy}
              </div>
            )}
          </div>
        </section>
      </main>
      <dialog
        ref={inspection}
        onCancel={() => setInspect(false)}
        aria-label={isWalkthrough ? 'Browser receipts' : 'Worker receipts'}
      >
        <div className="sheet">
          <button className="close" aria-label="Close" onClick={() => setInspect(false)}>
            <X />
          </button>
          <h2>{isWalkthrough ? 'Browser receipts' : 'Worker receipts'}</h2>
          <p>
            {isWalkthrough
              ? 'This tab compared each source revision using the same matching rules as the local app. The full version uses NestJS, BullMQ and PostgreSQL.'
              : 'NestJS accepted each request. The BullMQ worker checked these source versions in PostgreSQL.'}
          </p>
          {jobList?.map((job) => (
            <div key={job.id}>
              <h3>
                Job #{job.id} · {isWalkthrough ? 'Browser' : 'HTTP ' + job.http} · {job.state}
              </h3>
              {job.result?.decisions?.map((r) => (
                <div className="revision" key={r.id}>
                  <strong>{r.id}</strong>
                  <span>
                    {r.previous ? 'v' + r.previous + ' → ' : ''}v{r.version}
                  </span>
                  <span>{r.outcome}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </dialog>
    </div>
  );
}

import { useState } from 'react';
import { ArrowUpRight, ArrowRight, Check, Download, FileUp, Play, RotateCw } from 'lucide-react';
import { type Data, type Trip, api, date, download, isWalkthrough } from '../lib/data';
import { type Run, type Panel, workflow } from '../lib/workflow';

export function ImportPanel({
  data,
  initial,
  busy,
  submit,
}: {
  data: Data;
  initial: string;
  busy: boolean;
  submit: (csv: string) => void;
}) {
  const [file, setFile] = useState(initial);
  const [error, setError] = useState('');
  return (
    <>
      <div className="sheet-head">
        <span>CSV · Up to 100 trips</span>
        <h2 id="title">Import trips</h2>
        <p>
          Use fictional data only. The sample contains two Sep 16 trips and a correction to Lisa Su’s planned distance.
        </p>
      </div>
      <div className="actions">
        <button
          className="link"
          onClick={() => {
            setFile(data.sample);
            setError('');
          }}
        >
          Load sample <ArrowRight />
        </button>
        <button className="link" onClick={() => download('sample-routes.csv', data.sample)}>
          Download CSV <Download />
        </button>
      </div>
      <label className="file">
        <FileUp /> Choose a CSV file
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setFile('');
            setError('');
            try {
              if (f.size > 25000) throw Error();
              setFile(await f.text());
            } catch {
              setError('Choose a readable CSV up to 25 KB.');
            }
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <label className="field">
        CSV preview · edit or paste below
        <textarea
          className="csv"
          rows={7}
          spellCheck={false}
          maxLength={25000}
          placeholder={data.sample.split('\n')[0]}
          value={file}
          onChange={(e) => {
            setFile(e.target.value);
            setError('');
          }}
        />
      </label>
      <div className="sheet-foot">
        <p>
          {isWalkthrough
            ? 'The CSV stays in this tab. Refresh to reset the example.'
            : 'The worker checks trip IDs and versions to prevent duplicate imports.'}
        </p>
        <button className="pill" disabled={busy || !file.trim()} onClick={() => submit(file)}>
          Run import <ArrowRight />
        </button>
      </div>
    </>
  );
}

export function Guide({
  data,
  replayed,
  show,
  inspect,
  review,
  run,
  busy,
}: {
  data: Data;
  replayed: boolean;
  show: (p: Panel) => void;
  inspect: boolean;
  review: (t: Trip) => void;
  run: () => void;
  busy: boolean;
}) {
  const { imported, match, variance } = workflow(data, replayed);
  const steps = [
    {
      label: 'Import sample trips',
      body: isWalkthrough
        ? 'Compare three CSV rows to the trips in this browser. Every tab starts with fresh examples.'
        : 'Next.js sends three CSV rows to NestJS. Inspect the job to see which rows the BullMQ worker saved.',
      done: imported,
      action: imported && inspect ? () => show('inspect') : run,
      verb: imported && inspect ? 'Inspect run' : 'Import now',
    },
    {
      label: 'Match Sam Altman',
      body: 'Two drivers share a name. Use the North dispatch record to select D-218 before approving TR-1815.',
      done: !match,
      action: () => match && review(match),
      verb: 'Match driver',
    },
    {
      label: 'Resolve a 41 km difference',
      body: 'Ada’s return route changed. Use the dispatch note on TR-1810 to explain the variance.',
      done: !variance,
      action: () => variance && review(variance),
      verb: 'Review trip',
    },
    {
      label: 'Run the file again',
      body: 'Compare trip IDs and versions. Repeating the same report should leave the number of trips unchanged.',
      done: replayed,
      action: run,
      verb: 'Replay import',
    },
  ];
  return (
    <>
      <div className="sheet-head">
        <span>90-second walkthrough</span>
        <h2 id="title">Try the workflow</h2>
        <p>Each action uses the running application. All trips and approvals are fictional.</p>
      </div>
      {steps.map((s, i) => (
        <div key={s.label} className="step">
          <span>{s.done ? <Check /> : '0' + (i + 1)}</span>
          <div>
            <h3>{s.label}</h3>
            <p>{s.body}</p>
            {(!s.done || i === 0 || i === 3) && (
              <button disabled={busy || (i === 3 && !imported)} className="link" onClick={s.action}>
                {s.verb}
                <ArrowUpRight />
              </button>
            )}
          </div>
        </div>
      ))}
      <div className="actions">
        <button className="link" onClick={() => show('rate')}>
          Check FX <ArrowUpRight />
        </button>
        <button className="link" onClick={() => show('mcp')}>
          {isWalkthrough ? 'Preview a read-only MCP response' : 'Run a read-only MCP tool'}{' '}
          <ArrowUpRight />
        </button>
      </div>
    </>
  );
}
export function Inspect({
  run,
  openTrip,
  activity,
}: {
  run: Run;
  openTrip: (id: string) => void;
  activity: () => void;
}) {
  const { id, type, queuedAt, startedAt, endedAt, state, result } = run;
  if (isWalkthrough)
    return (
      <>
        <div className="sheet-head">
          <span>
            Browser job #{id} · {state}
          </span>
          <h2 id="title">{type === 'import' ? 'Import details' : 'Recorded observation'}</h2>
          <p>{result?.message}</p>
        </div>
        <p>
          This tab ran the checks in memory. The local project handles jobs with Redis and BullMQ.
        </p>
        {result?.decisions?.map((row) => (
          <button className="revision" key={row.id} onClick={() => openTrip(row.id)}>
            <strong>{row.id}</strong>
            <span>
              {row.previous ? 'v' + row.previous + ' → ' : ''}v{row.version}
            </span>
            <span>{row.outcome}</span>
            <ArrowUpRight />
          </button>
        ))}
        <button className="link" onClick={activity}>
          View activity <ArrowUpRight />
        </button>
      </>
    );
  return (
    <>
      <div className="sheet-head">
        <span>
          Job #{id} · {state}
        </span>
        <h2 id="title">{type === 'import' ? 'Import' : 'Exchange rate'} details</h2>
        <p>{result?.message || run.cause || 'Waiting for the queue.'}</p>
      </div>
      <div className="step">
        <span>01</span>
        <div>
          <h3>NestJS accepted the request</h3>
          <code>
            POST /api/jobs/{type} → {run.http}
          </code>
          <p>
            The controller validated the request and returned job #{id}. The page polls for its
            status.
          </p>
        </div>
      </div>
      <div className="step">
        <span>02</span>
        <div>
          <h3>Redis and BullMQ</h3>
          <p>
            {queuedAt && startedAt
              ? 'Queued for ' + Math.max(0, startedAt - queuedAt) + ' ms. '
              : ''}
            {startedAt && endedAt
              ? 'The worker finished in ' + Math.max(0, endedAt - startedAt) + ' ms.'
              : 'Worker status · ' + state}
          </p>
          <code>
            GET /api/jobs/{id} → {state}
          </code>
        </div>
      </div>
      <div className="step">
        <span>03</span>
        <div>
          <h3>Prisma and PostgreSQL</h3>
          <p>
            {type === 'import'
              ? 'One transaction checks the source version for each ID. Select a trip to see its current record.'
              : 'An update changes open estimates. Approved amounts stay fixed.'}
          </p>
        </div>
      </div>
      {result?.decisions?.map((row) => (
        <button className="revision" key={row.id} onClick={() => openTrip(row.id)}>
          <strong>{row.id}</strong>
          <span>
            {row.previous !== null ? 'v' + row.previous + ' → ' : ''}v{row.version}
          </span>
          <span>{row.outcome}</span>
          <ArrowUpRight />
        </button>
      ))}
      <div className="actions">
        <button className="link" onClick={activity}>
          View activity <ArrowUpRight />
        </button>
      </div>
    </>
  );
}

export function Rate({
  rate,
  sync,
  busy,
}: {
  rate: Data['rate'];
  sync: () => void;
  busy: boolean;
}) {
  return (
    <>
      <div className="sheet-head">
        <span>
          {rate.source === 'valet'
            ? 'Bank of Canada · Valet'
            : rate.source === 'recorded'
              ? 'Recorded · Bank of Canada Valet'
              : 'Seeded fallback · offline sample'}
        </span>
        <h2 id="title">Exchange rate</h2>
        <p>
          1 USD = {(rate.units / 10000).toFixed(4)} CAD · {date(rate.day, true)}
        </p>
      </div>
      <h3>How the estimate works</h3>
      <p>
        We multiply reported kilometres by US$0.58 and the current exchange rate, then round to the
        nearest Canadian cent. Approved amounts stay fixed.
      </p>
      <h3>Bank of Canada</h3>
      <p>
        {isWalkthrough
          ? 'Try a recorded Bank of Canada observation from Dec 16, 2026. The full local project can sync live rates. No trip data leaves this tab.'
          : 'Sync reads the latest published FXUSDCAD observation. No trip data leaves the app. If the service is unavailable, the current rate stays in place.'}
      </p>
      <a
        className="link"
        rel="noreferrer"
        target="_blank"
        href="https://www.bankofcanada.ca/valet/observations/FXUSDCAD/json?recent=30"
      >
        View source data <ArrowUpRight />
      </a>
      <div className="sheet-foot">
        <button className="pill" onClick={sync} disabled={busy}>
          {isWalkthrough ? 'Apply recorded rate' : 'Sync live rate'} <RotateCw />
        </button>
      </div>
    </>
  );
}
const tools = [
  [
    'list_exceptions',
    'List flagged trips',
    'Find unresolved trip IDs, reasons and differences in kilometres.',
  ],
  [
    'review_summary',
    'Summarize the fleet',
    'Check counts, the estimated total and the current rate.',
  ],
  ['explain_trip', 'Explain one trip', 'Compare the plan, mileage and approval checks for one ID.'],
];
function ToolReport({ output }: { output: string }) {
  let value;
  try {
    value = JSON.parse(output);
  } catch {
    return <p role="alert">{output}</p>;
  }
  return (
    <div className="tool-view" aria-live="polite">
      {Array.isArray(value) ? (
        <>
          <h3>{value.length} trips to review</h3>
          {value.map((row) => (
            <div className="tool-row" key={row.trip}>
              <b>{row.trip}</b>
              <span>{row.reasons.join(' · ')}</span>
              <strong>
                {row.difference_km > 0 ? '+' : ''}
                {row.difference_km} km
              </strong>
            </div>
          ))}
        </>
      ) : value.id ? (
        <>
          <h3>
            {value.id} · {value.state}
          </h3>
          <p>
            {value.reported} km reported · {value.planned} km planned
          </p>
          <p>{value.reasons.join(' · ') || 'No flags'}</p>
        </>
      ) : value.trips !== undefined ? (
        <>
          <h3>
            {value.trips} trips · {value.reported_km} km
          </h3>
          <p>
            {value.approved} approved · {value.review} need review
          </p>
        </>
      ) : (
        <p>Response received</p>
      )}
      <details>
        <summary>View JSON response</summary>
        <pre>{output}</pre>
      </details>
    </div>
  );
}
export function Mcp({ data }: { data: Data }) {
  const [tool, setTool] = useState(tools[0][0]);
  const [id, setId] = useState(
    data.trips.find((t) => t.state === 'review')?.id ?? data.trips[0].id,
  );
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    setOutput('');
    try {
      const result = await api('tools/' + tool, tool === 'explain_trip' ? { id } : {});
      setOutput(JSON.stringify(result, null, 2));
    } catch {
      setOutput('The MCP server could not answer. Check the local API.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="sheet-head">
        <span>
          {isWalkthrough ? 'Browser simulation · No MCP connection' : 'Read-only · stdio'}
        </span>
        <h2 id="title">MCP tools</h2>
        <p>
          Query the current fleet without revealing driver names or review notes. These tools can’t
          edit a trip.
        </p>
      </div>
      <label className="field">
        Choose a tool
        <select
          disabled={busy}
          value={tool}
          onChange={(e) => {
            setTool(e.target.value);
            setOutput('');
          }}
        >
          {tools.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <p>{tools.find((t) => t[0] === tool)?.[2]}</p>
      {tool === 'explain_trip' && (
        <label className="field">
          Trip ID
          <select
            disabled={busy}
            value={id}
            onChange={(e) => {
              setId(e.target.value);
              setOutput('');
            }}
          >
            {data.trips.map((t) => (
              <option key={t.id}>{t.id}</option>
            ))}
          </select>
        </label>
      )}
      <div className="actions">
        <button disabled={busy} className="pill" onClick={run}>
          {busy ? 'Reading…' : isWalkthrough ? 'Preview response' : 'Run tool'}
          <Play />
        </button>
        <code>{tool}</code>
      </div>
      {output && <ToolReport output={output} />}
    </>
  );
}
export function Architecture({
  run,
  show,
  start,
  busy,
  practice,
}: {
  practice:()=>void;
  run?: Run;
  show: (p: Panel) => void;
  start: () => void;
  busy: boolean;
}) {
  return (
    <>
      <div className="sheet-head">
        <span>Independent interview demo · Synthetic data</span>
        <h2 id="title">How it works</h2>
        <button className="link" onClick={practice}>Start guided demo <ArrowUpRight/></button>
        {isWalkthrough ? (
          <p>
            Trips stay in browser memory. Google Maps displays public routes. Toronto supplies historical
            road data. The queue and database run only in the local build. Refresh to reset.
          </p>
        ) : (
          <>
            <a className="link" href="/code-map.html" target="_blank" rel="noreferrer">
              Explore the code map <ArrowUpRight />
            </a>
            <p>
              A fleet CSV supplies driver names and kilometres. The finance export contains only
              matched driver IDs and approved estimates.
            </p>
          </>
        )}
      </div>
      <div className="step">
        <span>01</span>
        <div>
          <h3>Match trip and city data</h3>
          <p>
            Google Maps shows a possible drive. React
            groups Toronto collision reports by local hour and checks distance to the Gardiner. No
            driver data goes to either provider.
          </p>
        </div>
      </div>
      <div className="step">
        <span>02</span>
        <div>
          <h3>NestJS and TypeScript</h3>
          <p>
            Next.js submits seven CSV fields. A NestJS service validates the input, queues work and
            returns HTTP 202 with a job ID.
          </p>
        </div>
      </div>
      <div className="step">
        <span>03</span>
        <div>
          <h3>BullMQ, Redis and PostgreSQL</h3>
          <p>
            A worker compares source revisions and saves changes with Prisma in one transaction.
            Matching trip IDs and versions make retries safe. A stale manual approval returns HTTP
            409.
          </p>
        </div>
      </div>
      <div className="step">
        <span>04</span>
        <div>
          <h3>Check the results</h3>
          <p>
            {isWalkthrough
              ? 'Preview the recorded exchange rate or read a simulated MCP report.'
              : 'Refresh open estimates with the Bank of Canada or query flagged trips through a read-only MCP server.'}
          </p>
          <div className="actions">
            <button className="link" onClick={() => show('rate')}>
              Exchange rate <ArrowUpRight />
            </button>
            <button className="link" onClick={() => show('mcp')}>
              MCP tools <ArrowUpRight />
            </button>
          </div>
        </div>
      </div>
      <div className="sheet-foot">
        <button className="link" onClick={() => show('guide')}>
          Demo guide <ArrowUpRight />
        </button>
        {run?.type === 'import' ? (
          <button className="pill" onClick={() => show('inspect')}>
            Inspect job #{run.id}
            <ArrowRight />
          </button>
        ) : (
          <button className="pill" disabled={busy} onClick={start}>
            Import sample trips <ArrowRight />
          </button>
        )}
      </div>
    </>
  );
}

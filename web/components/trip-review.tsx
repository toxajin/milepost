import { useState } from 'react';
import { Check, ArrowRight, ArrowUpRight, RotateCcw } from 'lucide-react';
import { type Trip, type Data, key, cash, date } from '../lib/data';
import { route, evidence, difference, reason } from '../lib/workflow';

export function Review({
  trip: t,
  data,
  busy,
  save,
  importFile,
}: {
  trip: Trip;
  data: Data;
  busy: boolean;
  save: (driverId: string, note: string) => void;
  importFile: () => void;
}) {
  const [driver, setDriver] = useState(t.driverId ?? '');
  const [note, setNote] = useState('');
  const matches = data.drivers.filter((d) => key(d.name) === key(t.name));
  const approved = t.state === 'approved';
  const requiresNote = t.reasons.includes('Distance variance');
  const record = evidence(t);
  const wrongRecord = t.dispatch?.driverId && t.dispatch.driverId !== driver;
  const missing = !driver
    ? 'Select the driver shown on the dispatch record.'
    : wrongRecord
      ? 'Choose the ID that matches the sample dispatch record.'
      : requiresNote && note.trim().length < 3
        ? 'Add a note explaining the distance difference.'
        : '';
  const holder = matches.find((d) => d.id === driver);
  const source = data.rate.source === 'valet' ? 'Bank of Canada' : data.rate.source === 'recorded' ? 'Recorded FX' : 'Seeded FX';
  const pct = Math.round((Math.abs(t.reported - t.planned) / t.planned) * 1000) / 10;
  return (
    <>
      <div className="sheet-head">
        <span>
          {t.id} &nbsp; / &nbsp; {date(t.day, true)}
        </span>
        <h2 id="title">{t.name}</h2>
        <p>{route(t)}</p>
      </div>
      <div className="figures">
        <div>
          Fleet plan<strong>{t.planned} km</strong>
        </div>
        <div>
          Reported<strong>{t.reported} km</strong>
        </div>
        <div>
          {approved ? 'Approved' : 'Estimated'} CAD<strong>{cash(t.amount)}</strong>
        </div>
      </div>
      {!approved && (
        <p className="equation">
          {t.reported} km × US$0.58 × {(data.rate.units / 10000).toFixed(4)} · {source} ·{' '}
          {date(data.rate.day)}
        </p>
      )}
      {approved ? (
        <>
          <h3>
            Approved for {holder?.team} · {driver}
          </h3>
          <p>{t.note || 'No review note was required.'}</p>
          <p>
            Reopening clears this decision. The next approval will use the current exchange rate.
          </p>
        </>
      ) : !matches.length ? (
        <>
          <h3>No driver matches this name</h3>
          <p>
            Correct the name in the CSV and import a newer version of {t.id}. You can check names in
            Drivers.
          </p>
        </>
      ) : (
        <>
          {matches.length > 1 && (
            <>
              <h3>Which {t.name} drove this trip?</h3>
              {record && (
                <div className="source-record">
                  <span>Sample dispatch record</span>
                  <strong>{record}</strong>
                </div>
              )}
              {!record && (
                <p>
                  The file gives only a name. Check the driver ID with dispatch before choosing a
                  match.
                </p>
              )}
              <fieldset className="choices">
                <legend className="sr">Matching drivers</legend>
                {matches.map((p) => (
                  <label key={p.id}>
                    <input
                      type="radio"
                      name="driver"
                      onChange={() => setDriver(p.id)}
                      checked={driver === p.id}
                    />
                    <span>
                      {p.team} team <small>{p.id}</small>
                    </span>
                  </label>
                ))}
              </fieldset>
            </>
          )}
          {requiresNote ? (
            <>
              <h3>
                {difference(t)} ({pct}%)
              </h3>
              <p>A difference above 10% needs a note before approval.</p>
              {record && matches.length === 1 && (
                <div className="source-record">
                  <span>Sample dispatch record</span>
                  {record}
                  <button className="link" onClick={() => setNote(record)}>
                    Use dispatch note <ArrowRight />
                  </button>
                </div>
              )}
            </>
          ) : (
            matches.length === 1 && (
              <>
                <h3>{reason(t)}</h3>
                <p>
                  {t.name} matches {holder?.team} · {driver}. The {pct}% difference is within the
                  10% tolerance.
                </p>
              </>
            )
          )}
          {(requiresNote || matches.length === 1) && (
            <label className="field">
              Review note {requiresNote ? '(required)' : '(optional)'}
              <textarea
                rows={2}
                maxLength={240}
                value={note}
                placeholder="What did dispatch confirm?"
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          )}
        </>
      )}
      <div className="sheet-foot">
        {!matches.length && !approved ? (
          <button className="pill" onClick={importFile}>
            Import corrected CSV <ArrowUpRight />
          </button>
        ) : (
          <>
            <p aria-live="polite">
              {approved
                ? 'Remove ' + cash(t.amount) + ' from the approved total.'
                : missing ||
                  'Add ' + cash(t.amount) + ' CAD to ' + t.name + '’s approved estimate.'}
            </p>
            <button
              className="pill"
              disabled={busy || (!approved && !!missing)}
              onClick={() => save(driver, note)}
            >
              {approved ? (
                <>
                  Reopen trip <RotateCcw />
                </>
              ) : (
                <>
                  Approve trip <Check />
                </>
              )}
            </button>
          </>
        )}
      </div>
    </>
  );
}

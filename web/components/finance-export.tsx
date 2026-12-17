import { Download } from 'lucide-react';
import { type Trip, approvedTrips, downloadFinance, financeRows, cash, date } from '../lib/data';
import { sum } from '../lib/workflow';

export function Finance({ trips }: { trips: Trip[] }) {
  const rows = financeRows(trips);
  const estimate = sum(approvedTrips(trips));
  const included = approvedTrips(trips).sort((a, b) => b.day.localeCompare(a.day));
  return (
    <>
      <div className="sheet-head">
        <span>Finance export · milepost-finance.csv</span>
        <h2 id="title">Approved trips</h2>
        <p>Only trips with a confirmed driver ID and an approved CAD amount go into this report.</p>
      </div>
      <div className="figures">
        <div>
          Included<strong>{rows.length} trips</strong>
        </div>
        <div>
          Held back<strong>{trips.length - rows.length} trips</strong>
        </div>
        <div>
          Total CAD<strong>{estimate}</strong>
        </div>
      </div>
      <div className="approved-list" role="region" aria-label="Approved trip details" tabIndex={0}>
        {included.map((t) => (
          <div key={t.id} className="approved-row">
            <div>
              <strong>{t.name}</strong>
              <span>
                {t.driverId} · {t.id}
              </span>
            </div>
            <div>
              <strong>{t.route.replace(' to ', ' → ')}</strong>
              <span>{date(t.day, true)}</span>
            </div>
            <div>
              <strong>{cash(t.amount)}</strong>
              <span>{t.reported} km</span>
            </div>
          </div>
        ))}
        {!rows.length && <p>No approved trips yet. Open a trip in the log to review it.</p>}
      </div>
      <p className="privacy-line">
        The export uses driver IDs and frozen amounts. Names and notes stay out of the CSV.
      </p>
      <div className="sheet-foot">
        <p>Download a local CSV. No payments are sent.</p>
        <button className="pill" disabled={!rows.length} onClick={() => downloadFinance(trips)}>
          Download approved CSV <Download />
        </button>
      </div>
    </>
  );
}

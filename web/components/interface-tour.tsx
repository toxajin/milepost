import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp, X } from 'lucide-react';
import { isWalkthrough } from '../lib/data';
import type { View, Panel } from '../lib/workflow';

type Stop = {
  area: string;
  title: string;
  body: string;
  target: string;
  view?: View;
  panel?: Panel;
  landing?: boolean;
};
export const stops: Stop[] = [
  {
    area: 'Start',
    title: 'Check a mileage claim',
    body: 'A driver reports 147 km from Niagara Falls to Toronto. The plan was 130 km. Follow the same report from the map to the finance export. This tour saves nothing.',
    target: '[data-stop="start"]',
    landing: true,
  },
  {
    area: 'Trip planner',
    title: 'Find the extra 17 km',
    body: 'Compare the fleet plan with the driver’s mileage. A difference over 10% needs a note. Choose two public addresses to see the Google route and planned kilometres.',
    target: '[data-stop="distance"]',
    landing: true,
    panel: 'add',
  },
  {
    area: 'Traffic history',
    title: 'Replay the trip day',
    body: 'These are real collision reports near the Gardiner Expressway on September 15. Replay shows the Toronto leg of the drive, one report at a time.',
    target: '[data-stop="history"]',
    landing: true,
    panel: 'history',
  },
  {
    area: 'Evidence',
    title: 'What explains the extra 17 km?',
    body: 'A nearby collision cannot prove a detour. The dispatch record confirms a stop in Burlington. Now see how a corrected plan changes this trip.',
    target: '[data-stop="evidence"]',
    landing: true,
    panel: 'traffic',
  },
  {
    area: 'Import CSV',
    title: 'Trace a correction',
    body: 'The fleet sent a revised plan of 146 km for trip TR-1814. Matching the trip ID and revision lets Milepost update one row and skip it on a retry.',
    target: 'textarea.csv',
    panel: 'import',
  },
  {
    area: 'Trip log',
    title: 'Find trips that need review',
    body: 'Choose Needs review to find missing driver IDs and unusual distances. Open a row to compare its route, mileage and dispatch record.',
    target: '[data-stop="queue"]',
  },
  {
    area: 'Review',
    title: 'Match a driver by ID',
    body: 'Two drivers share the name Sam Altman. Dispatch assigns TR-1815 to the North team, D-218. A reviewer confirms that ID before approving.',
    target: '.trip-approval .choices, .trip-approval .sheet-foot',
    panel: 'trip',
  },
  {
    area: 'Drivers',
    title: 'Check one driver’s trips',
    body: 'Each row groups trips by driver ID. View trips opens that person’s log. A claim with an unresolved name stays out of these totals.',
    view: 'Drivers',
    target: '.driver-row',
  },
  {
    area: 'Activity',
    title: 'Trace a decision',
    body: 'Check when a file arrived and who approved a trip. Each new import leaves a receipt so you can investigate retries.',
    view: 'Activity',
    target: '[data-stop="audit"]',
  },
  {
    area: 'Integrations',
    title: 'Check the data sources',
    body: isWalkthrough
      ? 'Google calculates distances. Toronto Police publish historical collisions. This guest demo previews currency and read-only MCP results. The local app runs the actual services.'
      : 'Google Routes plans the drive. Toronto Police publish collisions and the Bank of Canada provides exchange rates. Read-only MCP tools explain flagged trips.',
    view: 'Integrations',
    target: '[data-stop="sources"]',
  },
  {
    area: 'Finance export',
    title: 'Send only approved trips',
    body: 'Check how many trips made the export. The CSV uses driver IDs and leaves out notes. Now try the steps yourself and run the same file twice.',
    panel: 'finance',
    target: '.finance-dialog .figures',
  },
];

// A native dialog keeps focus in the guide even while a review sheet is open.
// The ring follows the real control on resize, without altering the app layout.
export function InterfaceTour({
  index,
  move,
  exit,
  practice,
  stay,
}: {
  index: number;
  move: (n: number) => void;
  exit: () => void;
  practice: () => void;
  stay: () => void;
}) {
  const layer = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const [small, shrink] = useState(false);
  const step = stops[index];
  const last = index === stops.length - 1;
  useEffect(() => {
    const dialog = layer.current!,
      guide = card.current!,
      spotlight = ring.current!;
    let frame = 0;
    const item =
      document.querySelector<HTMLElement>(step.target) ??
      document.querySelector<HTMLElement>('.sheet-head, .trip-log .filters');
    function position() {
      const w = window.innerWidth,
        h = window.innerHeight;
      const cw = guide.offsetWidth,
        ch = guide.offsetHeight,
        gap = 22,
        pad = 14;
      const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(x, b));
      let x = (w - cw) / 2,
        y = h - ch - pad;
      if (item) {
        const r = item.getBoundingClientRect();
        const l = clamp(r.left - 6, 6, w - 12),
          t = clamp(r.top - 6, 6, h - 12),
          right = clamp(r.right + 6, l + 2, w - 6),
          bottom = clamp(r.bottom + 6, t + 2, h - 6);
        const cx = clamp((l + right - cw) / 2, pad, w - cw - pad);
        const cy = clamp((t + bottom - ch) / 2, pad, h - ch - pad);
        let top = t,
          base = bottom;
        if (w > 760 && right + gap + cw <= w - pad) {
          x = right + gap;
          y = cy;
        } else if (w > 760 && l >= cw + gap + pad) {
          x = l - cw - gap;
          y = cy;
        } else if (h - bottom >= ch + gap + pad) {
          x = cx;
          y = w <= 760 ? h - ch - pad : bottom + gap;
        } else if (t >= ch + gap + pad) {
          x = cx;
          y = w <= 760 ? pad : t - ch - gap;
        } else if ((t + bottom) / 2 > h / 2) {
          x = cx;
          y = pad;
          top = Math.max(t, ch + pad + gap);
        } else {
          x = cx;
          y = h - ch - pad;
          base = Math.min(bottom, y - gap);
        }
        Object.assign(spotlight.style, {
          left: l + 'px',
          top: top + 'px',
          width: right - l + 'px',
          height: Math.max(base - top, 0) + 'px',
        });
      }
      Object.assign(guide.style, { left: x + 'px', top: Math.max(8, y) + 'px' });
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(position);
    }
    const observer = new ResizeObserver(schedule);
    const start = requestAnimationFrame(() => {
      if (!dialog.isConnected) return;
      if (!dialog.open) dialog.showModal();
      if (item) {
        const rect = item.getBoundingClientRect();
        if (rect.bottom > innerHeight - 20 || rect.top < 15 || innerWidth <= 760)
          item.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        observer.observe(item);
      }
      observer.observe(guide);
      position();
      guide.querySelector<HTMLElement>('.coach-next')?.focus({ preventScroll: true });
    });
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(start);
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      dialog.close();
    };
  }, [step]);
  return (
    <dialog
      className="tour-layer"
      ref={layer}
      aria-labelledby="coach-heading"
      aria-describedby="coach-copy"
      onCancel={(e) => {
        e.preventDefault();
        exit();
      }}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLSelectElement) return;
        if (e.key === 'ArrowLeft' && index > 0) {
          e.preventDefault();
          move(index - 1);
        }
        if (e.key === 'ArrowRight' && !last) {
          e.preventDefault();
          move(index + 1);
        }
      }}
    >
      <div ref={ring} className="tour-ring" aria-hidden="true" />
      <div ref={card} className="tour-card" data-small={small}>
        <div className="coach-top">
          <span>
            {index + 1} / {stops.length}
          </span>
          <label>
            {step.area} <ChevronDown />
            <select
              aria-label="Jump to a topic"
              value={index}
              onChange={(e) => move(Number(e.target.value))}
            >
              {stops.map((s, i) => (
                <option key={s.area} value={i}>
                  {i + 1}. {s.area}
                </option>
              ))}
            </select>
          </label>
          <button
            aria-label={small ? 'Show explanation' : 'Minimize explanation'}
            onClick={() => shrink((v) => !v)}
          >
            {small ? <ChevronDown /> : <ChevronUp />}
          </button>
          <button aria-label="Exit tour" onClick={exit}>
            <X />
          </button>
        </div>
        <progress aria-label="Tour progress" value={index + 1} max={stops.length} />
        <h2 id="coach-heading">{step.title}</h2>
        <p id="coach-copy">{step.body}</p>
        <div className="coach-actions">
          <button className="stay" onClick={index === 0 ? practice : stay}>
            {index === 0 ? 'Try the demo' : 'Explore here'}
          </button>
          {index > 0 && (
            <button className="coach-back" aria-label="Back" onClick={() => move(index - 1)}>
              <ArrowLeft />
            </button>
          )}
          <button className="pill coach-next" onClick={() => (last ? practice() : move(index + 1))}>
            {last ? 'Start guided demo' : 'Next'} <ArrowRight />
          </button>
        </div>
      </div>
    </dialog>
  );
}

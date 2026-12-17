import type { ReactNode } from 'react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { isWalkthrough } from '../lib/data';
import { featuredRoute } from '../../api/src/demo/routes';
import { TripMap } from './trip-map';

export function Landing({
  add,
  terms,
  logo,
  workspace,
  tour,
  explain,
  history,
}: {
  add: () => void;
  terms: () => void;
  logo: ReactNode;
  workspace: () => void;
  tour: () => void;
  explain: () => void;
  history: () => void;
}) {
  return (
    <div className="landing">
      <header className="landing-top">
        <button aria-label="Milepost home" onClick={() => window.scrollTo(0, 0)}>
          {logo}
        </button>
        <div>
          <button onClick={workspace}>Trip log</button>
          <button onClick={explain}>How it works</button>
          <button data-tour-launch onClick={tour}>
            Take a tour <ArrowUpRight />
          </button>
        </div>
      </header>
      <main className="case-layout">
        <section className="case-copy" aria-label="Trip investigation">
          <span className="eyeline">Niagara Falls → Toronto</span>
          <h1>
            Check trip
            <br /> mileage
            <i />
          </h1>
          <p>
            The fleet planned 130 km. The driver reported 147 km. Check the route and see why
            Milepost flagged the extra 17 km.
          </p>
          <div className="case-actions">
            <button className="pill investigate" data-stop="start" onClick={add}>
              Add trip <ArrowRight />
            </button>
            <button className="link" onClick={history}>
              Traffic history <ArrowUpRight />
            </button>
          </div>
        </section>
        <section className="case-route" aria-label={featuredRoute}>
          <TripMap route={featuredRoute} showStops />
        </section>
      </main>
      <footer className="case-footer">
        <span>
          {isWalkthrough ? 'Browser demo' : 'Local API'} · Fictional trips · Independent of Cardata
          · <button onClick={terms}>Terms &amp; privacy</button>
        </span>
        <span>Ontario, Canada · Sample trip · Sep 15, 2026</span>
      </footer>
    </div>
  );
}

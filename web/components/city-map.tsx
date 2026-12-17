import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { LocateFixed, Minus, Plus } from 'lucide-react';
import type { TrafficState } from '../lib/use-traffic';
import { clock, corridor } from '../lib/traffic';

type Viewport = { x: number; y: number; zoom: number };
const fullMap = { x: 250, y: 200, zoom: 1 };
const gardiner = { x: 184, y: 298, zoom: 2.05 };
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const labels: [number, number, string, number][] = [
  [125, 230, 'Etobicoke', 1],
  [247, 246, 'Toronto', 1],
  [250, 110, 'North York', 1],
  [366, 147, 'Scarborough', 1],
  [285, 350, 'Lake Ontario', 1],
  [196, 258, 'High Park', 2],
  [115, 276, 'Islington', 2],
  [153, 335, 'Mimico', 2],
  [269, 325, 'Toronto Islands', 2],
  [313, 222, 'East York', 2],
];
// The vector drawing and all report points use the same Toronto projection.
export function CityMap({
  state,
  pick,
  focus,
  explore,
}: {
  state: TrafficState;
  pick: (key: string) => void;
  focus: number;
  explore: boolean;
}) {
  const { reports, chosen, radius } = state;
  const initial = radius === 0 ? fullMap : gardiner;
  const [view, setView] = useState<Viewport>(initial);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; start: Viewport; scale: number } | null>(null);
  const { zoom, x, y } = view;
  const markers = 1 / zoom;
  const citywide = radius === 0;
  // Several downtown reports share a block or even the same coordinates.
  // Draw the active one last so its marker stays visible during a replay.
  const pins = chosen ? [...reports.filter((r) => r.key !== chosen.key), chosen] : reports;
  const route = corridor.map((p) => p.join(',')).join(' ');
  function move(cx: number, cy: number, z: number) {
    setView({ x: clamp(cx, 93, 403), y: clamp(cy, 35, 370), zoom: clamp(z, 1, 6) });
  }
  function zoomBy(k: number) {
    if (zoom * k <= 1) setView(fullMap);
    else move(x, y, zoom * k);
  }
  useEffect(() => {
    if (!focus || !chosen || !explore) setView(initial);
    else move(chosen.x, chosen.y, 3.5);
  }, [focus, explore, chosen?.key, citywide]);
  // Keep the point under the cursor in place during a wheel zoom.
  useEffect(() => {
    const map = svg.current;
    if (!map) return;
    function wheel(event: WheelEvent) {
      if (!map || event.ctrlKey || event.metaKey || event.deltaY === 0) return;
      const matrix = map.getScreenCTM();
      if (!matrix) return;
      const target = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      const next = clamp(zoom * (event.deltaY < 0 ? 1.25 : 0.8), 1, 6);
      if (next === zoom) return;
      event.preventDefault();
      if (next === 1) setView(fullMap);
      else
        move(
          target.x + ((x - target.x) * zoom) / next,
          target.y + ((y - target.y) * zoom) / next,
          next,
        );
    }
    map.addEventListener('wheel', wheel, { passive: false });
    return () => map.removeEventListener('wheel', wheel);
  }, [x, y, zoom]);
  function down(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('[role=button]')) return;
    const scale = svg.current?.getScreenCTM()?.a;
    if (!scale) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, start: view, scale };
  }
  function pan(e: PointerEvent<SVGSVGElement>) {
    const d = drag.current;
    if (!d || !e.isPrimary) return;
    move(
      d.start.x - (e.clientX - d.x) / d.scale,
      d.start.y - (e.clientY - d.y) / d.scale,
      d.start.zoom,
    );
  }
  return (
    <>
      <svg
        className="network"
        ref={svg}
        viewBox={[x - 250 / zoom, y - 200 / zoom, 500 / zoom, 400 / zoom].join(' ')}
        aria-label="Toronto street map. Use arrow keys to pan, plus and minus to zoom, Home to reset."
        tabIndex={0}
        role="group"
        onPointerDown={down}
        onPointerMove={pan}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onDoubleClick={(e) => {
          if (!(e.target as Element).closest('[role=button]')) zoomBy(1.6);
        }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          const step = 36 / zoom;
          switch (e.key) {
            case 'ArrowLeft':
              move(x - step, y, zoom);
              break;
            case 'ArrowRight':
              move(x + step, y, zoom);
              break;
            case 'ArrowDown':
              move(x, y + step, zoom);
              break;
            case 'ArrowUp':
              move(x, y - step, zoom);
              break;
            case '+':
            case '=':
              zoomBy(1.5);
              break;
            case '-':
              zoomBy(1 / 1.5);
              break;
            case 'Home':
              setView(initial);
              break;
            default:
              return;
          }
          e.preventDefault();
        }}
      >
        <image width="500" height="400" href="/toronto.svg" />
        {labels
          .filter((row) => zoom >= row[3])
          .map(([a, b, name]) => (
            <text
              key={name}
              x={a}
              y={b}
              textAnchor="middle"
              fontSize={(name === 'Toronto' ? 15 : 10) * markers}
            >
              {name}
            </text>
          ))}
        {!citywide && (
          <>
            {explore && <polyline className="buffer" strokeWidth={20 * radius} points={route} />}
            <polyline className="corridor-back" strokeWidth={7 * markers} points={route} />
            <polyline className="corridor" strokeWidth={3.7 * markers} points={route} />
            {[
              [...corridor[0], 'Hwy 427'],
              [...corridor[corridor.length - 1], 'Downtown'],
            ].map(([a, b, name]) => (
              <g key={name} transform={'translate(' + a + ',' + b + ') scale(' + markers + ')'}>
                <circle r="5" fill="#fff" stroke="#1d28ff" strokeWidth="3" />
                <text
                  x={name === 'Downtown' ? 9 : -9}
                  textAnchor={name === 'Downtown' ? 'start' : 'end'}
                  y="3"
                  fontSize="11"
                >
                  {name}
                </text>
              </g>
            ))}
          </>
        )}
        {pins.map((r) => (
          <g
            key={r.key}
            className="incident"
            aria-pressed={chosen?.key === r.key}
            role="button"
            tabIndex={0}
            transform={'translate(' + r.x + ',' + r.y + ') scale(' + markers + ')'}
            aria-label={'Inspect ' + r.label + ' at ' + clock(r.at)}
            onClick={() => pick(r.key)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                pick(r.key);
              }
            }}
          >
            <title>
              {r.label} · {clock(r.at)} ET
            </title>
            <circle
              pointerEvents="none"
              r="13"
              fill="#fd572e"
              opacity={explore && r.key === chosen?.key ? 0.38 : 0.16}
            />
            <circle
              r={chosen?.key === r.key ? 9 : 6}
              fill={chosen?.key === r.key ? '#142e49' : '#ff5a28'}
              stroke="white"
              strokeWidth="2"
            />
          </g>
        ))}
      </svg>
      <div className="map-tools">
        <button aria-label="Zoom in" disabled={zoom >= 6} onClick={() => zoomBy(1.5)}>
          <Plus />
        </button>
        <button aria-label="Zoom out" disabled={zoom <= 1} onClick={() => zoomBy(1 / 1.5)}>
          <Minus />
        </button>
        <button aria-label="Fit route" onClick={() => setView(initial)}>
          <LocateFixed />
        </button>
      </div>
    </>
  );
}

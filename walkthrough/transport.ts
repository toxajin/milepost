// Every tab gets its own synthetic workspace in memory. Only explicit address checks and public sample indices can reach the road planner.
// Only the domain rules and example input are shared with the NestJS server.
import { assess, candidates, estimate, outside, readCsv, revision, roster, type Input } from '../api/src/trips/rules';
import { demoRows, sample } from '../api/src/demo/fixtures';
import { dispatch } from '../api/src/demo/dispatch';
import type { Data, Trip } from '../web/lib/data';
import type { Run } from '../web/lib/workflow';

import { itineraries, type DriveRequest } from '../api/src/demo/routes';
export const isWalkthrough = true;
export async function requestPlan(route: DriveRequest, signal:AbortSignal) {
  if(typeof route !== 'string') return fetch('/road-plan/estimate',{method:'POST',signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'origin',headers:{'Content-Type':'application/json','X-Milepost-Check':'route'},body:JSON.stringify(route)});
  const id=Object.keys(itineraries).indexOf(route);
  if(id<0) throw Error('Unknown destination');
  return fetch('/road-plan/'+id,{signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',headers:{'X-Milepost-Check':'route'}});
}
const rate = { units: 14412, day: '2026-12-15', source: 'snapshot' };
const events: Data['events'] = [];
const receipts = new Map<string, Run>();
let reviewer = 'Guest';
function event(title: string, detail: string, tripId: string | null = null) {
  events.unshift({ id: (events[0]?.id ?? 0) + 1, at: new Date().toISOString(), title, detail, tripId });
  events.splice(60);
}
function reasons(trip: Trip) {
  return trip.state === 'approved' ? [] : [
    ...(!trip.driverId ? [candidates(trip.name, roster).length ? 'Duplicate name' : 'No match'] : []),
    ...(outside(trip.planned,trip.reported) ? ['Distance variance'] : []),
  ];
}
function makeTrip(row: Input, change: number, approved = false): Trip {
  const matched = assess(row, roster);
  const trip: Trip = {
    ...row, change, driverId: matched.driverId, dispatch: dispatch(row),
    state: approved ? 'approved' : matched.state === 'ready' ? 'ready' : 'review',
    note: approved ? 'Approved in the example batch.' : '',
    amount: estimate(row.reported, rate.units), reasons: [],
  };
  trip.reasons = reasons(trip);
  return trip;
}
const trips = new Map(demoRows.map((row,i) => [row.id, makeTrip(row,1,i >= 7 || i === 3)]));
event('Sample workspace loaded','17 trips from 9 drivers. Three exceptions need review.');
function snapshot(): Data {
  return structuredClone({trips: [...trips.values()].sort((a,b) => b.day.localeCompare(a.day) || b.id.localeCompare(a.id)),
    drivers: roster, rate, events, sample });
}
function runImport(csv: string) {
  if (csv.length > 25000) throw Error('Use a report up to 25,000 characters.');
  const rows = readCsv(csv);
  const counts = { new:0,updated:0,unchanged:0,locked:0,stale:0,conflict:0 };
  const decisions = rows.map(row => {
    const old = trips.get(row.id);
    const outcome = revision(old ?? null, row);
    counts[outcome]++;
    if (outcome === 'new' || outcome === 'updated')
      trips.set(row.id,makeTrip(row,(old?.change ?? 0)+1));
    return { id:row.id, version:row.version, previous:old?.version ?? null, outcome };
  });
  const message = Object.entries(counts).filter(([,n])=>n).map(([k,n])=>n+' '+k).join(' · ');
  if (counts.new || counts.updated) event('Route report imported',reviewer+' · '+message);
  return { message, ...counts, decisions };
}
function useStoredObservation() {
  // Historical observation checked in the local integration rehearsal.
  Object.assign(rate, {units:14470,day:'2026-12-16',source:'recorded'});
  for(const trip of trips.values()) if(trip.state !== 'approved') trip.amount=estimate(trip.reported,rate.units);
  const message='Recorded rate · 1 USD = 1.4470 CAD · Dec 16, 2026';
  event('Recorded observation applied',message);
  return {message};
}
function explain(tool: string,id?: string) {
  const {trips: rows}=snapshot();
  if(tool==='list_exceptions') return rows.filter(t=>t.state==='review').map(t=>({
    trip:t.id, reasons:t.reasons,difference_km:t.reported-t.planned,
  }));
  if(tool==='review_summary') return {
    trips:rows.length,review:rows.filter(t=>t.state==='review').length,
    approved:rows.filter(t=>t.state==='approved').length,
    reported_km:rows.reduce((n,t)=>n+t.reported,0),total_cad:rows.reduce((n,t)=>n+t.amount,0)/100,
    current_cad_per_usd:rate.units/10000,rate_date:rate.day,rate_source:rate.source,
  };
  const t=id && trips.get(id);
  if (tool!=='explain_trip'||!t) throw Error('Choose a trip.');
  return {id, planned:t.planned,reported:t.reported,state:t.state,reasons:t.reasons,estimate_cad:t.amount/100};
}
type Command = { csv?:string; action?:string; driverId?:string; note?:string; id?:string; change?:number };
export async function api(path:string, body?:Command, _status?: (code:number)=>void): Promise<any> {
  if(path==='dashboard') return snapshot();
  const [resource, id] = path.split('/');
  if(resource==='profile') {
    reviewer = id==='in' ? 'Jordan Ellis' : 'Guest';
    event('Reviewer switched',reviewer+' · Browser demo');
    return { reviewer };
  }
  if (resource === 'tools' && id) return explain(id,body?.id);
  if (resource === 'jobs' && body && (id==='import'||id==='rates')) {
    const jobId=String(receipts.size+1);
    const result=id==='import' ? runImport(body.csv ?? '') : useStoredObservation();
    receipts.set(jobId,{ id:jobId, state:'completed', http:0, type:id, sample:body.csv===sample, result });
    return {id:jobId};
  }
  if (resource==='jobs' && id && receipts.has(id)) return structuredClone(receipts.get(id));
  if (resource==='trips' && id && body) {
    const t=trips.get(id);
    if (!t || t.change!==body.change) throw Error('The trip changed. Open it again.');
    const reopen=body.action==='reopen';
    if (reopen !== (t.state==='approved')) throw Error('Refresh this decision.');
    const matches=candidates(t.name,roster);
    const selected=body.driverId || t.driverId;
    const note=body.note?.trim() ?? '';
    if (!reopen) {
      if (!matches.some(d=>d.id===selected) || (t.dispatch?.driverId && t.dispatch.driverId!==selected))
        throw Error('Use the driver shown in dispatch.');
      if (outside(t.planned,t.reported) && note.length<3) throw Error('Explain the distance difference.');
    }
    t.driverId=reopen ? matches.length===1 ? matches[0]!.id : null : selected;
    t.note=reopen?'':note;
    t.change++;
    t.amount=estimate(t.reported,rate.units);
    t.state=!reopen?'approved':!t.driverId || outside(t.planned,t.reported)?'review':'ready';
    t.reasons=reasons(t);
    event(id+(reopen?' reopened':' approved'),[reviewer,t.driverId,t.name,t.note].filter(Boolean).join(' · '),id);
    return {ok:true};
  }
  throw Error('That action is only available in the local project.');
}

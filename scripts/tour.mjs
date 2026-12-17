import fs from 'node:fs';
import {fileURLToPath} from 'node:url';

process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const graph=JSON.parse(fs.readFileSync('graphify-out/graph.json','utf8'));
const tour=[
 ['React','Import three rows','web/components/guided-demo.tsx','async function submit(', 'React sends the CSV to NestJS and polls the returned job ID. The status and receipts on screen come from the worker.'],
 ['NestJS','Start the API','api/src/main.ts','NestFactory.create', 'NestFactory builds the application from AppModule. Next.js forwards API requests to the loopback listener inside the same container.'],
 ['NestJS','Wire up the domain','api/src/app.module.ts','@Module','AppModule imports the TripsModule. Open the next file to see who handles a request and where its dependencies come from.'],
 ['NestJS','Register the service','api/src/trips/trips.module.ts','@Module','The trips module registers the controller and injectable service. StorageModule provides the database and queue.'],
 ['NestJS','Return HTTP 202','api/src/trips/trips.controller.ts',"@Post('jobs/:type')",'The controller accepts the job and exposes a separate status endpoint. An accepted request can still fail later.'],
 ['Queue','Validate before enqueueing','api/src/trips/trips.service.ts','async enqueue(', 'The service rejects malformed rows and duplicate IDs before work reaches Redis. Retries handle transient failures.'],
 ['Queue','Process the report','api/src/jobs/worker.ts','async process(', 'A separate BullMQ worker parses the report and starts a serializable database transaction. It can run independently of the web tier.'],
 ['PostgreSQL','Apply the rows together','api/src/jobs/imports.ts','async function importTrips(', 'The worker looks up each source ID, records an outcome and writes changes with the audit event. One failed write rolls back the transaction.'],
 ['PostgreSQL','Skip repeated versions','api/src/trips/rules.ts','function revision(', 'An unchanged revision produces no write. Older, conflicting and approved revisions have distinct outcomes. This is why two replays can finish with one set of trips.'],
 ['PostgreSQL','Protect each approval','api/src/trips/trips.service.ts','async decide(', 'The server checks the revision, driver and note. A stale browser receives 409. The transaction freezes the approved amount in cents and saves the event.'],
 ['React','Send the same file twice','web/components/guided-demo.tsx','function race()', 'Two requests run concurrently. Compare both job IDs, every approved amount and the number of distinct trip IDs before and after.'],
 ['Integration','Refresh the FX rate','api/src/jobs/worker.ts','const res = await fetch(', 'The worker queries a fixed public Bank of Canada series. The request contains no driver or trip data. Open estimates use the latest rate.'],
 ['Integration','Inspect through MCP','api/src/mcp/server.ts',"'list_exceptions',",'A read-only stdio tool returns flagged trip IDs and reasons. Names and review notes stay out of the result.'],
 ['Tests','Check the browser path','e2e/mileage.spec.ts',"test('review a duplicate", 'Playwright checks an invalid approval through the API, then resolves the driver in Chrome and verifies the audit log.'],
 ['Docker','Run locally','compose.yaml','  app:', 'The local Compose project starts the app after PostgreSQL and Redis become healthy. Next.js, NestJS and the worker run as separate processes.'],
 ['Kubernetes','Add application replicas','infra/kubernetes/05-autoscaling.yaml','kind: HorizontalPodAutoscaler','Kubernetes can scale app pods from two to five and workers from one to four using CPU requests. This requires a cluster with metrics. The laptop runs Compose.'],
 ['Open data','Load Toronto collision reports','web/lib/traffic.ts','export async function readTraffic(', 'The date picker sends only one date to the Toronto Police collision archive. Credentials, referrers and driver data are omitted. A failed fetch is visible and the dated trip has a local snapshot.'],
 ['Mapping','Find incidents along the route','web/lib/traffic.ts','function distanceToRoute(', 'Project Toronto coordinates onto the map and measure distance to the Gardiner Expressway. A radius narrows the evidence. Time and location alone cannot prove a detour.'],
 ['Integration','Read current segment times','web/lib/travel.ts','export function readings(', 'Validate the City of Calgary payload. Preserve the city clock, keep the newest observation per road segment and show a labelled fallback on failure.'],
 ['React','Build one synthetic trip','web/components/add-trip.tsx','export function AddTrip(', 'Search the local Niagara Falls and Toronto street index or enter two public addresses. A selection or confirmation starts the map immediately and schedules the distance lookup. A single row reuses the same import, matching and approval rules as the CSV workflow.'],
 ['Maps','Show the right map','web/components/trip-map.tsx','export function TripMap(', 'Sample routes and confirmed addresses load Google Maps inline. Imported addresses need permission before a map opens. A one-way preview cannot establish how far someone drove.'],
 ['Routes','Calculate a capped route','api/src/demo/route-provider.ts','async compare(', 'Both servers use this connector. Reserve a slot before sending public addresses to Google. Return only distance and minutes. The form rounds the plan and offers manual entry if the check fails.'],
];
const read=p=>fs.readFileSync(p,'utf8');
const rows=tour.map(([area,title,file,pattern,description])=>{
 const lines=read(file).split('\n');
 const index=lines.findIndex(line=>line.includes(pattern));
 if(index<0)throw Error(file+' missing '+pattern);
 const start=Math.max(0,index-1);
 const code=lines.slice(start,start+12).map(s=>/password|DATABASE_URL|:local-miles@/i.test(s)?'  # Database settings omitted':s);
 return {area,title,file,description,line:index+1,start:start+1,code};
});
fs.mkdirSync('.tours',{recursive:true});
fs.writeFileSync('.tours/architect-milepost.tour',JSON.stringify({title:'Milepost • Follow a trip',steps:rows.map(({file,line,title,description})=>({file,line,title,description}))},null,2)+'\n');
const nodes=graph.nodes.filter(n=>n.source_file&&/^(api\/src|web\/(components|lib|app)|e2e|api\/test)/.test(n.source_file)&&/\.tsx?$/.test(n.source_file));
const selected=new Set(nodes.map(n=>n.id));
const symbols=nodes.map(n=>({id:n.id,label:n.label,file:n.source_file,at:n.source_location}));
const edges=(graph.edges ?? graph.links).filter(e=>selected.has(e.source)&&selected.has(e.target)).map(e=>[e.source,e.target,e.relation]);
const payload=JSON.stringify({rows,symbols,edges}).replaceAll('<','\\u003c');
const html=read('docs/map.template.html').replace('/* MILEPOST_DATA */',()=>payload);
if(/\/home\/|local-miles|postgresql:\/\/|@gmail\.com|10\.\d+\.\d+\.\d+\b/.test(html))throw Error('Unexpected private data in the guide');
fs.writeFileSync('web/public/code-map.html',html);
fs.writeFileSync('START-HERE.html',html);
console.log({steps:rows.length,symbols:symbols.length,connections:edges.length});

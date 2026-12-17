// An independent stdio process. Only the local application is read.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const server = new McpServer({ name: 'milepost', version: '1.0.0' });
const annotations = { readOnlyHint: true, openWorldHint: false, destructiveHint: false };
const text = (value: unknown) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }],
});
type Row = {
  id: string;
  planned: number;
  reported: number;
  state: string;
  reasons: string[];
  amount: number;
};
async function read() {
  const res = await fetch('http://127.0.0.1:3311/api/dashboard', {
    signal: AbortSignal.timeout(4500),
  });
  if (!res.ok) throw new Error('Milepost unavailable');
  return (await res.json()) as {
    trips: Row[];
    rate: { day: string; units: number; source: string };
  };
}
server.registerTool(
  'review_summary',
  {
    description: 'Summarize mileage and estimated CAD totals for the demo fleet.',
    annotations,
    inputSchema: {},
  },
  async () => {
    const { trips, rate } = await read();
    return text({
      trips: trips.length,
      review: trips.filter((t) => t.state === 'review').length,
      approved: trips.filter((t) => t.state === 'approved').length,
      reported_km: trips.reduce((n, t) => n + t.reported, 0),
      total_cad: trips.reduce((n, t) => n + t.amount, 0) / 100,
      current_cad_per_usd: rate.units / 10000,
      rate_date: rate.day,
      rate_source: rate.source,
    });
  },
);
server.registerTool(
  'list_exceptions',
  {
    description: 'List flagged trip IDs and reasons. Excludes driver names.',
    annotations,
    inputSchema: {},
  },
  async () => {
    const { trips } = await read();
    return text(
      trips
        .filter((x) => x.state === 'review')
        .map((t) => ({ trip: t.id, reasons: t.reasons, difference_km: t.reported - t.planned })),
    );
  },
);
server.registerTool(
  'explain_trip',
  {
    description: 'Read the recorded and planned distance and checks on one trip.',
    annotations,
    inputSchema: { id: z.string().regex(/^TR-\d{4,8}$/) },
  },
  async ({ id }) => {
    const row = (await read()).trips.find((t) => t.id === id);
    if (!row) return { ...text({ error: 'Unknown trip' }), isError: true };
    const { planned, reported, state, reasons, amount } = row;
    return text({ id, planned, reported, state, reasons, estimate_cad: amount / 100 });
  },
);
await server.connect(new StdioServerTransport());

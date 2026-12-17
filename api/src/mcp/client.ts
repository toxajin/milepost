import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';

export async function callTool(name: string, id?: string) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('./server.js', import.meta.url))],
  });
  const client = new Client({ name: 'milepost-inspector', version: '1.0.0' });
  try {
    await client.connect(transport);
    const result = await client.callTool({ name, arguments: id ? { id } : {} });
    const content = result.content as { text: string }[];
    return JSON.parse(content[0]!.text);
  } finally {
    await client.close();
  }
}

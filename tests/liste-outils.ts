/** Liste des outils telle que la voit un client MCP. `npx tsx tests/liste-outils.ts > tests/reference/outils-0.5.0.json` */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/server.js';

export async function listeOutils() {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const server = createServer();
  const client = new Client({ name: 'test', version: '1' });
  await Promise.all([server.connect(a), client.connect(b)]);
  const { tools } = await client.listTools();
  const instructions = client.getInstructions() ?? '';
  await client.close();
  return { tools, instructions };
}
if (process.argv[1]?.endsWith('liste-outils.ts')) {
  const { tools } = await listeOutils();
  console.log(JSON.stringify(tools.map(({ name, inputSchema, outputSchema, annotations }) => ({ name, inputSchema, outputSchema, annotations }))));
}

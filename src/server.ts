import { VERSION } from './version.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerContactTools } from './tools/contacts.js';
import { registerSearchTools } from './tools/searches.js';
import { registerProprieteTools } from './tools/proprietes.js';
import { registerAgendaTools } from './tools/agenda.js';
import { registerProjetTools } from './tools/projets.js';
import { registerTransactionTools } from './tools/transactions.js';
import { registerGedTools } from './tools/ged.js';
import { registerAiTools } from './tools/ai.js';
import { registerReferentialTools } from './tools/referentials.js';
import { registerRelaisTools } from './tools/relais.js';
import { INSTRUCTIONS } from './instructions.js';

/**
 * Construit un serveur MCP configuré avec tous les outils MyKeyz.
 * Utilisé par les deux transports (stdio et HTTP).
 */
export function createServer(): McpServer {
  const server = new McpServer({ name: 'mykeyz-mcp', version: VERSION }, { instructions: INSTRUCTIONS });
  registerReferentialTools(server);
  registerContactTools(server);
  registerSearchTools(server);
  registerProprieteTools(server);
  registerAgendaTools(server);
  registerProjetTools(server);
  registerTransactionTools(server);
  registerGedTools(server);
  registerAiTools(server);
  registerRelaisTools(server);
  return server;
}

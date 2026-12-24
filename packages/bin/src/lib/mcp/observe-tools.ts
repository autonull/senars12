/**
 * Observe MCP Tools — Self-Observation & Repair Loop.
 *
 * Registrars are split by concern: run/verify/export tools vs replay/batch tools.
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerObserveBundleTools } from './observe-bundle-tools';
import { registerObserveRunTools } from './observe-run-tools';
import type { ObserveToolsOptions } from './observe-tools-common';

export type { ObserveToolsOptions } from './observe-tools-common';
export { serveBundleDirectory } from './observe-serve';

export function registerObserveTools(server: McpServer, options: ObserveToolsOptions): void {
  registerObserveRunTools(server, options);
  registerObserveBundleTools(server, options);
}

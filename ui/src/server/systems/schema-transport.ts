import type { SchemaStatus, SystemsAvailability, TransportStatus } from '@senars/protocol/index';
import type { ConnectionReader } from '../connection-bridge';
import { unavailable } from './helpers';

const SCHEMA_CONTRACTS = [
  { id: 'schema.truth', name: 'Truth Schema', description: 'Validates truth values and source quality.', source: 'packages/schemas/src/truth.ts' },
  { id: 'schema.reasoning-budget', name: 'Reasoning Budget Schema', description: 'Validates reasoning budget constraints.', source: 'packages/schemas/src/reasoning-budget.ts' },
  { id: 'schema.cognitive-events', name: 'Cognitive Events Schema', description: 'Validates cognitive event log entries.', source: 'packages/schemas/src/cognitive-events.ts' },
  { id: 'schema.governance', name: 'Governance Schema', description: 'Validates governance proposals and decisions.', source: 'packages/schemas/src/governance.ts' },
  { id: 'schema.gate-io', name: 'Gate I/O Schema', description: 'Validates gate inputs and outputs.', source: 'packages/schemas/src/gate-io.ts' },
  { id: 'schema.proposal', name: 'Proposal Schema', description: 'Validates self-modification proposals.', source: 'packages/schemas/src/proposal.ts' },
  { id: 'schema.rule-table', name: 'Rule Table Schema', description: 'Validates rule table structure.', source: 'packages/schemas/src/rule-table.ts' },
  { id: 'schema.task', name: 'Task Schema', description: 'Validates task types and punctuation.', source: 'packages/schemas/src/task.ts' },
  { id: 'schema.derivation-records', name: 'Derivation Records Schema', description: 'Validates derivation step records.', source: 'packages/schemas/src/derivation-records.ts' },
  { id: 'schema.formalization', name: 'Formalization Schema', description: 'Validates formalization candidates.', source: 'packages/schemas/src/formalization.ts' },
] as const;

export function schemaStatus(): SchemaStatus {
  const availability: SystemsAvailability = {
    available: true,
    reason: 'Schema contract module; no live state attached.',
  };
  return {
    availability: { available: true },
    contracts: SCHEMA_CONTRACTS.map((contract) => ({ ...contract, availability })),
  };
}

const TRANSPORT_CHANNELS = [
  {
    id: 'transport.http',
    name: 'HTTP transport',
    description: 'HTTP/REST transport for remote access.',
    availability: { available: true, reason: 'UI server serves HTTP/REST endpoints while running.' },
  },
  {
    id: 'transport.ws',
    name: 'WebSocket transport',
    description: 'WebSocket transport for real-time communication.',
    availability: { available: true, reason: 'UI server serves the WebSocket protocol while running.' },
  },
  {
    id: 'transport.cli',
    name: 'CLI transport',
    description: 'Command-line interface transport.',
    availability: unavailable('CLI REPL runs in a separate process; not attached to the Workspace server.'),
  },
  {
    id: 'transport.irc',
    name: 'IRC transport',
    description: 'IRC transport for chat integration.',
    availability: unavailable('IRC bot transport requires a configured IRC connection.'),
  },
  {
    id: 'transport.mcp',
    name: 'MCP transport',
    description: 'Model Context Protocol transport.',
    availability: unavailable('MCP server runs in a separate process.'),
  },
  {
    id: 'transport.stdio',
    name: 'Stdio transport',
    description: 'Standard I/O transport for subprocess communication.',
    availability: unavailable('Stdio transport is reserved for subprocess usage.'),
  },
] as const;

const DETACHED_CONNECTION_TYPES: Readonly<Record<string, string>> = {
  'transport.cli': 'cli',
  'transport.irc': 'irc',
  'transport.mcp': 'mcp',
  'transport.stdio': 'stdio',
};

const channelAvailability = (
  channel: (typeof TRANSPORT_CHANNELS)[number],
  connections?: ConnectionReader
): SystemsAvailability => {
  const connectionType = DETACHED_CONNECTION_TYPES[channel.id];
  if (!connections || !connectionType) return { ...channel.availability };
  const matches = [...connections.getConnections().values()].filter(
    (connection) => connection.type === connectionType
  );
  if (matches.length === 0) {
    return unavailable(`${channel.name} connection is not configured in this server process.`);
  }
  const connected = matches.filter((connection) => connection.state === 'connected');
  if (connected.length > 0) {
    return {
      available: true,
      reason: `Connected connection(s): ${connected.map((connection) => connection.id).join(', ')}.`,
    };
  }
  const states = matches
    .map((connection) => `${connection.id} (${connection.state})`)
    .join(', ');
  return unavailable(`${channel.name} connection is not connected: ${states}.`);
};

/** Inspect UI transports and live detached-connection state when a bridge is attached. */
export function transportStatus(connections?: ConnectionReader): TransportStatus {
  return {
    availability: { available: true },
    channels: TRANSPORT_CHANNELS.map((channel) => ({
      ...channel,
      availability: channelAvailability(channel, connections),
    })),
  };
}


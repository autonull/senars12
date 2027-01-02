import type { SchemaStatus, SystemsAvailability, TransportStatus } from '@senars/protocol/index';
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

export function transportStatus(): TransportStatus {
  return {
    availability: { available: true },
    channels: TRANSPORT_CHANNELS.map((channel) => ({
      ...channel,
      availability: { ...channel.availability },
    })),
  };
}


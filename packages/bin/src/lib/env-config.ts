/**
 * Bin-level environment configuration (storage, auth, app shell).
 * Transport addresses resolve through `createConnectionConfigsFromEnv`
 * (`@senars/io`) — the single source of truth for `ENABLE_*` gates.
 */

import { cachePath, envBool, envCsv, envInt, envStr, envStrOr } from '@senars/config';

export interface EpisodicConfig {
  memoryPath: string;
  retentionDays: number;
}

export interface AuthConfig {
  secret: string | undefined;
  connectionIds: string[];
}

export interface AppEnvConfig {
  enableWebUI: boolean;
  histfile: string;
}

export interface BinEnvConfig {
  episodic: EpisodicConfig;
  auth: AuthConfig;
  app: AppEnvConfig;
}

export interface DialogueEnvConfig {
  enabled: boolean;
  captureAll: boolean;
  maxTurnsPerSession: number;
  autoRetrospect: boolean;
  retention: 'hash-only' | 'with-text';
  textStorePath: string;
  attribution: 'explicit' | 'cues';
}

export function readEpisodicConfig(): EpisodicConfig {
  return {
    memoryPath: envStrOr(cachePath('episodes'), 'EPISODIC_MEMORY_PATH'),
    retentionDays: envInt('EPISODIC_RETENTION_DAYS', 30),
  };
}

export function readAuthConfig(): AuthConfig {
  return {
    secret: envStr('AUTH_SECRET'),
    connectionIds: envCsv(['irc-main', 'http-main', 'ws-main'], 'AUTH_CONNECTION_IDS'),
  };
}

export function readAppEnvConfig(): AppEnvConfig {
  return {
    enableWebUI: envBool('ENABLE_WEB_UI'),
    histfile: envStrOr('/tmp/senars_history', 'SENARS_HISTFILE'),
  };
}

export function readDialogueConfig(): DialogueEnvConfig {
  return {
    enabled: envBool('DIALOGUE_ENABLED'),
    captureAll: envBool('DIALOGUE_CAPTURE_ALL'),
    maxTurnsPerSession: envInt('DIALOGUE_MAX_TURNS', 500),
    autoRetrospect: envBool('DIALOGUE_AUTO_RETROSPECT'),
    retention: (envStr('DIALOGUE_RETENTION') as 'hash-only' | 'with-text') ?? 'hash-only',
    textStorePath: envStrOr('./.cache/dialogue/text', 'DIALOGUE_TEXT_STORE_PATH'),
    attribution: (envStr('DIALOGUE_ATTRIBUTION') as 'explicit' | 'cues') ?? 'explicit',
  };
}

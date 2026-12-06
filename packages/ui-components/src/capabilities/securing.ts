import { z } from 'zod';
import type { Capability } from '../core/capability.js';
import { createCapability } from '../core/capability.js';

export interface SecuringConfig {
  readonly csp: boolean;
  readonly xss: boolean;
  readonly sanitization: boolean;
  readonly trustedTypes: boolean;
}

interface TrustedTypePolicy {
  readonly name: string;
  createHTML: (input: string) => TrustedHTML;
  createScript: (input: string) => TrustedScript;
  createScriptURL: (input: string) => TrustedScriptURL;
}

type TrustedHTML = {};
type TrustedScript = {};
type TrustedScriptURL = {};

export interface SecuringApi {
  readonly sanitize: (html: string) => string;
  readonly trustedTypes: (policyName: string) => TrustedTypePolicy | null;
  readonly nonce: () => string;
  readonly csp: (directives: Record<string, string[]>) => string;
}

export const SecuringCapability = createCapability<SecuringConfig, SecuringApi>({
  name: 'securing',
  version: '1.0.0',
  configSchema: z.object({
    csp: z.boolean().default(true),
    xss: z.boolean().default(true),
    sanitization: z.boolean().default(true),
    trustedTypes: z.boolean().default(true),
  }),
  defaultConfig: { csp: true, xss: true, sanitization: true, trustedTypes: true },
  api: {} as SecuringApi,
  defaultImpl: (config, emit) => ({
    sanitize: (html: string) => html,
    trustedTypes: (policyName: string) => null,
    nonce: () => Math.random().toString(36).substring(2),
    csp: (directives) =>
      Object.entries(directives)
        .map(([k, v]) => `${k} ${v.join(' ')}`)
        .join('; '),
  }),
  dependencies: [],
});

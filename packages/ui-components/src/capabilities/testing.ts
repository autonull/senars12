import { z } from 'zod';
import type { Capability } from '../core/capability.js';
import { createCapability } from '../core/capability.js';
import type { Component } from '../core/types.js';

export interface TestingConfig {
  readonly property: boolean;
  readonly visual: boolean;
  readonly a11y: boolean;
  readonly contract: boolean;
  readonly runs: number;
  readonly seed: number;
}

export interface PropertyOptions {
  readonly runs?: number;
  readonly seed?: number;
}

export interface PropertyResult {
  readonly name: string;
  readonly passed: boolean;
  readonly runs: number;
  readonly seed: number;
  readonly failures: PropertyFailure[];
}

export interface PropertyFailure {
  readonly run: number;
  readonly value: unknown;
  readonly message: string;
}

export interface A11yCheck {
  readonly passed: boolean;
  readonly violations: A11yViolation[];
}

export interface A11yViolation {
  readonly rule: string;
  readonly target: string;
  readonly message: string;
}

export interface ContractCheck {
  readonly name: string;
  readonly passed: boolean;
  readonly missing: string[];
}

export interface TestingApi {
  readonly property: <T>(
    name: string,
    generate: (random: () => number) => T,
    predicate: (value: T) => boolean,
    options?: PropertyOptions
  ) => PropertyResult;
  readonly snapshot: (name: string, value: unknown) => string;
  readonly a11y: (element: HTMLElement) => A11yCheck;
  readonly contract: (component: Component) => ContractCheck;
}

const createRandom = (seed: number) => {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
};

const stableSerialize = (value: unknown): string => {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'undefined';
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, entry]) => `${JSON.stringify(key)}:${stableSerialize(entry)}`);
  return `{${entries.join(',')}}`;
};

const hash = (input: string): string => {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
};

export const TestingCapability = createCapability<TestingConfig, TestingApi>({
  name: 'testing',
  version: '1.0.0',
  configSchema: z.object({
    property: z.boolean().default(true),
    visual: z.boolean().default(false),
    a11y: z.boolean().default(true),
    contract: z.boolean().default(true),
    runs: z.number().int().positive().default(100),
    seed: z.number().int().default(1),
  }),
  defaultConfig: { property: true, visual: false, a11y: true, contract: true, runs: 100, seed: 1 },
  api: {} as TestingApi,
  defaultImpl: (config, emit) => ({
    property: (name, generate, predicate, options) => {
      if (!config.property) {
        return { name, passed: true, runs: 0, seed: config.seed, failures: [] };
      }
      const runs = options?.runs ?? config.runs;
      const seed = options?.seed ?? config.seed;
      const random = createRandom(seed);
      const failures: PropertyFailure[] = [];
      for (let run = 0; run < runs; run += 1) {
        const value = generate(random);
        try {
          if (!predicate(value)) {
            failures.push({ run, value, message: 'Property returned false' });
          }
        } catch (error) {
          failures.push({
            run,
            value,
            message: error instanceof Error ? error.message : String(error),
          });
        }
        if (failures.length > 0) break;
      }
      const result = { name, passed: failures.length === 0, runs, seed, failures };
      emit('property', result);
      return result;
    },
    snapshot: (_name, value) => hash(stableSerialize(value)),
    a11y: (element) => {
      const violations: A11yViolation[] = [];
      const role = element.getAttribute('role');
      const label = element.getAttribute('aria-label') ?? element.getAttribute('aria-labelledby');
      if (!role && !label) {
        violations.push({
          rule: 'missing-accessible-name',
          target: element.tagName.toLowerCase(),
          message: 'Element has neither a role nor an accessible name',
        });
      }
      const describedBy = element.getAttribute('aria-describedby');
      if (describedBy && !document.getElementById(describedBy)) {
        violations.push({
          rule: 'missing-describedby',
          target: describedBy,
          message: `aria-describedby references missing element '${describedBy}'`,
        });
      }
      if (!config.a11y) violations.length = 0;
      const check = { passed: violations.length === 0, violations };
      emit('a11y', check);
      return check;
    },
    contract: (component) => {
      const missing: string[] = [];
      if (!component.ai?.purpose) missing.push('ai.purpose');
      if (!component.spec?.props) missing.push('spec.props');
      if (!component.spec?.state) missing.push('spec.state');
      if (!component.spec?.events) missing.push('spec.events');
      if (Object.keys(component.capabilities).length === 0) missing.push('capabilities');
      if (config.contract && !component.ai?.patterns?.length) missing.push('ai.patterns');
      const check = { name: component.name, passed: missing.length === 0, missing };
      emit('contract', check);
      return check;
    },
  }),
  dependencies: [],
});

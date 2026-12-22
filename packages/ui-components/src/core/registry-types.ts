/**
 * Registry Types — artifact shapes produced by the component registry.
 */

import type { Capability } from './capability.js';
import type { Plugin } from './plugin.js';
import type { PresetConfig } from './preset.js';
import type { AIHints, CapabilitySet, Component, Spec } from './types.js';

export interface PackageExports {
  readonly main: string;
  readonly types: string;
  readonly imports: Record<string, string>;
  readonly require: Record<string, string>;
}

export interface StorybookConfig {
  readonly stories: string[];
  readonly addons: string[];
  readonly framework: string;
  readonly globals: Record<string, unknown>;
}

export interface BarrelFiles {
  readonly index: string;
  readonly components: string;
  readonly capabilities: string;
  readonly presets: string;
  readonly core: string;
}

export interface MDXFiles {
  [componentName: string]: string;
}

export interface CodemodFiles {
  [fromTo: string]: string;
}

export interface SchematicFiles {
  readonly component: string;
  readonly test: string;
  readonly story: string;
  readonly codemod: string;
  readonly docs: string;
}

export interface ValidationReport {
  readonly valid: boolean;
  readonly errors: ValidationError[];
  readonly warnings: ValidationWarning[];
  readonly stats: ValidationStats;
}

export interface ValidationError {
  readonly code: string;
  readonly message: string;
  readonly path: string;
  readonly severity: 'error' | 'warning';
}

export interface ValidationWarning {
  readonly code: string;
  readonly message: string;
  readonly path: string;
}

export interface ValidationStats {
  readonly components: number;
  readonly capabilities: number;
  readonly presets: number;
  readonly plugins: number;
  readonly exports: number;
  readonly stories: number;
  readonly docs: number;
}


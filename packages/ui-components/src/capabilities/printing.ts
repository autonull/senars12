import { z } from 'zod';
import type { Capability } from '../core/capability.js';
import { createCapability } from '../core/capability.js';

export interface PrintingConfig {
  readonly pagination: boolean;
  readonly headers: boolean;
  readonly footers: boolean;
  readonly pdf: boolean;
}

export interface PrintingApi {
  readonly print: (element: HTMLElement, options?: PrintOptions) => Promise<void>;
  readonly paginate: (element: HTMLElement, options: PaginationOptions) => HTMLElement[];
  readonly pdf: (element: HTMLElement, options?: PDFOptions) => Promise<Blob>;
}

export interface PrintOptions {
  readonly landscape?: boolean;
  readonly margins?: { top: string; right: string; bottom: string; left: string };
}

export interface PaginationOptions {
  readonly pageSize: 'A4' | 'Letter' | 'Legal';
  readonly orientation: 'portrait' | 'landscape';
  readonly margins: { top: string; right: string; bottom: string; left: string };
}

export interface PDFOptions {
  readonly filename: string;
  readonly format: 'A4' | 'Letter';
  readonly orientation: 'portrait' | 'landscape';
}

export const PrintingCapability = createCapability<PrintingConfig, PrintingApi>({
  name: 'printing',
  version: '1.0.0',
  configSchema: z.object({
    pagination: z.boolean().default(true),
    headers: z.boolean().default(true),
    footers: z.boolean().default(true),
    pdf: z.boolean().default(true),
  }),
  defaultConfig: { pagination: true, headers: true, footers: true, pdf: true },
  api: {} as PrintingApi,
  defaultImpl: (config, emit) => ({
    print: async (element) => window.print(),
    paginate: (element) => [element],
    pdf: async (element) => new Blob(['PDF'], { type: 'application/pdf' }),
  }),
  dependencies: ['layouting'],
});
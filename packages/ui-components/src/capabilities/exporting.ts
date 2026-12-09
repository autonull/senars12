import { z } from 'zod';
import type { Capability } from '../core/capability.js';
import { createCapability } from '../core/capability.js';

export interface ExportingConfig {
  readonly csv: boolean;
  readonly json: boolean;
  readonly png: boolean;
  readonly svg: boolean;
  readonly pdf: boolean;
}

export interface ExportingApi {
  readonly exportCsv: (data: unknown[][], options?: CSVOptions) => Blob;
  readonly exportJson: (data: unknown, options?: JSONOptions) => Blob;
  readonly exportImage: (
    element: HTMLElement,
    format: 'png' | 'svg',
    options?: ImageOptions
  ) => Promise<Blob>;
  readonly exportPdf: (element: HTMLElement, options?: PDFOptions) => Promise<Blob>;
}

export interface CSVOptions {
  readonly headers?: string[];
  readonly delimiter?: string;
  readonly bom?: boolean;
}

export interface JSONOptions {
  readonly pretty?: boolean;
  readonly replacer?: (key: string, value: unknown) => unknown;
}

export interface ImageOptions {
  readonly scale?: number;
  readonly quality?: number;
  readonly background?: string;
}

export interface PDFOptions {
  readonly format?: 'A4' | 'Letter';
  readonly orientation?: 'portrait' | 'landscape';
  readonly margins?: { top: string; right: string; bottom: string; left: string };
}

export const ExportingCapability = createCapability<ExportingConfig, ExportingApi>({
  name: 'exporting',
  version: '1.0.0',
  configSchema: z.object({
    csv: z.boolean().default(true),
    json: z.boolean().default(true),
    png: z.boolean().default(true),
    svg: z.boolean().default(true),
    pdf: z.boolean().default(true),
  }),
  defaultConfig: { csv: true, json: true, png: true, svg: true, pdf: true },
  api: {} as ExportingApi,
  defaultImpl: (config, emit) => ({
    exportCsv: (data, options) => {
      const delimiter = options?.delimiter ?? ',';
      const headers = options?.headers ?? (data[0] ? Object.keys(data[0] as object) : []);
      const rows = [
        headers.join(delimiter),
        ...data.map((row) =>
          headers.map((h) => (row as unknown as Record<string, unknown>)[h] ?? '').join(delimiter)
        ),
      ];
      const csv = rows.join('\n');
      return new Blob([options?.bom ? '\uFEFF' : '', csv], { type: 'text/csv' });
    },
    exportJson: (data, options) => {
      const json = JSON.stringify(data, options?.replacer, options?.pretty ? 2 : 0);
      return new Blob([json], { type: 'application/json' });
    },
    exportImage: async (element, format) => {
      return new Blob([`${format}`], { type: `image/${format}` });
    },
    exportPdf: async (element, options) => {
      return new Blob(['PDF'], { type: 'application/pdf' });
    },
  }),
  dependencies: [],
});

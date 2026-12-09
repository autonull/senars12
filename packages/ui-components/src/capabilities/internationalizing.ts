import { z } from 'zod';
import type { Capability } from '../core/capability.js';
import { createCapability } from '../core/capability.js';
import { createSignal, type Signal } from '../core/signal.js';

export interface I18nConfig {
  readonly locale: string;
  readonly fallbackLocale: string;
  readonly messages: Record<string, Record<string, string>>;
  readonly pluralization?: (locale: string, count: number) => number;
}

export interface I18nApi {
  readonly t: (key: string, options?: Record<string, unknown>) => string;
  readonly tPlural: (key: string, count: number, options?: Record<string, unknown>) => string;
  readonly locale: Signal<string>;
  readonly direction: Signal<'ltr' | 'rtl'>;
  readonly setLocale: (locale: string) => Promise<void>;
  readonly addMessages: (locale: string, messages: Record<string, string>) => void;
  readonly getMessages: (locale: string) => Record<string, string> | undefined;
}

const rtlLocales = new Set(['ar', 'he', 'fa', 'ur', 'yi']);

export const InternationalizingCapability = createCapability<I18nConfig, I18nApi>({
  name: 'internationalizing',
  version: '1.0.0',
  configSchema: z.object({
    locale: z.string().default('en'),
    fallbackLocale: z.string().default('en'),
    messages: z.record(z.string(), z.record(z.string(), z.string())).default({}),
    pluralization: z.function().optional(),
  }),
  defaultConfig: {
    locale: 'en',
    fallbackLocale: 'en',
    messages: {},
  },
  api: {} as I18nApi,
  defaultImpl: (config, emit) => {
    const localeSignal = createSignal(config.locale);
    const directionSignal = createSignal<'ltr' | 'rtl'>(
      rtlLocales.has(config.locale) ? 'rtl' : 'ltr'
    );
    const messages = new Map<string, Record<string, string>>();

    for (const [locale, msgs] of Object.entries(config.messages)) {
      messages.set(locale, msgs);
    }

    const interpolate = (template: string, values: Record<string, unknown>): string => {
      return template.replace(/\{(\w+)\}/g, (match, key) => String(values[key] ?? match));
    };

    const getMessage = (locale: string, key: string): string | undefined => {
      const localeMessages = messages.get(locale);
      if (localeMessages?.[key]) return localeMessages[key];
      if (locale !== config.fallbackLocale) {
        const fallbackMessages = messages.get(config.fallbackLocale);
        if (fallbackMessages?.[key]) return fallbackMessages[key];
      }
      return undefined;
    };

    const pluralize = (locale: string, count: number): number => {
      if (config.pluralization) return config.pluralization(locale, count);
      if (locale.startsWith('zh') || locale.startsWith('ja') || locale.startsWith('ko')) return 0;
      if (locale === 'ar') {
        if (count === 0) return 0;
        if (count === 1) return 1;
        if (count === 2) return 2;
        if (count >= 3 && count <= 10) return 3;
        if (count >= 11 && count <= 99) return 4;
        return 5;
      }
      return count === 1 ? 0 : 1;
    };

    return {
      t: (key: string, options?: Record<string, unknown>) => {
        const locale = localeSignal.value;
        const message = getMessage(locale, key);
        if (message === undefined) return key;
        return interpolate(message, options ?? {});
      },
      tPlural: (key: string, count: number, options?: Record<string, unknown>) => {
        const locale = localeSignal.value;
        const pluralKey = `${key}.${pluralize(locale, count)}`;
        const message = getMessage(locale, pluralKey) ?? getMessage(locale, key);
        if (message === undefined) return key;
        return interpolate(message, { ...options, count });
      },
      locale: localeSignal,
      direction: directionSignal,
      setLocale: async (locale: string) => {
        localeSignal.value = locale;
        directionSignal.value = rtlLocales.has(locale) ? 'rtl' : 'ltr';
        emit('localeChange', locale);
      },
      addMessages: (locale: string, msgs: Record<string, string>) => {
        const existing = messages.get(locale) ?? {};
        messages.set(locale, { ...existing, ...msgs });
      },
      getMessages: (locale: string) => messages.get(locale),
    };
  },
  dependencies: [],
});

export function createI18nConfig(overrides: Partial<I18nConfig> = {}): I18nConfig {
  return {
    locale: 'en',
    fallbackLocale: 'en',
    messages: {},
    ...overrides,
  };
}

export const commonMessages = {
  en: {
    'button.loading': 'Loading...',
    'button.confirm': 'Confirm',
    'button.cancel': 'Cancel',
    'button.save': 'Save',
    'button.delete': 'Delete',
    'button.edit': 'Edit',
    'button.close': 'Close',
    'input.placeholder': 'Enter text...',
    'input.required': 'This field is required',
    'input.invalid': 'Invalid input',
    'tooltip.copy': 'Copy to clipboard',
    'tooltip.copied': 'Copied!',
    'alert.error': 'An error occurred',
    'alert.warning': 'Warning',
    'alert.info': 'Information',
    'alert.success': 'Success',
    'dialog.confirm': 'Are you sure?',
    'dialog.confirm.delete': 'This action cannot be undone.',
  },
  es: {
    'button.loading': 'Cargando...',
    'button.confirm': 'Confirmar',
    'button.cancel': 'Cancelar',
    'button.save': 'Guardar',
    'button.delete': 'Eliminar',
    'button.edit': 'Editar',
    'button.close': 'Cerrar',
    'input.placeholder': 'Ingrese texto...',
    'input.required': 'Este campo es obligatorio',
    'input.invalid': 'Entrada inválida',
    'tooltip.copy': 'Copiar al portapapeles',
    'tooltip.copied': '¡Copiado!',
    'alert.error': 'Ocurrió un error',
    'alert.warning': 'Advertencia',
    'alert.info': 'Información',
    'alert.success': 'Éxito',
    'dialog.confirm': '¿Está seguro?',
    'dialog.confirm.delete': 'Esta acción no se puede deshacer.',
  },
};

/**
 * The Studio — the one parametric app.
 *
 * It is not a component: it is a composition app registration. The shell owns
 * its chrome and its grid, reads the composition from the URL, and mounts the
 * surfaces each preset names. Adding an app is adding a row of data.
 */

import { type AppDescriptor, defineApp } from '../../framework/app';
import { defineBundle } from '../../framework/bundle';
import { DEFAULT_STUDIO_COMPOSITION, registerStudioPresets } from './presets';

registerStudioPresets();

/** Studio app descriptor — a composition app: chrome + grid, all data-driven. */
export const STUDIO_APP: AppDescriptor<'studio'> = defineApp({
  bundle: defineBundle({
    id: 'studio',
    name: 'Studio',
    description: 'Compose any workspace from surfaces',
    surfaces: {},
  }),
  icon: 'dashboard',
  composition: DEFAULT_STUDIO_COMPOSITION,
  connection: { url: '/ws', reconnect: true },
  capability: 'language',
});

export { DEFAULT_STUDIO_COMPOSITION, STUDIO_PRESETS } from './presets';

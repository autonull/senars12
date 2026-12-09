#!/usr/bin/env tsx
/**
 * `senars` (root package) bin — delegates to the `@senars/bin` entrypoint.
 * The published root tarball's `bin` (`dist/bin/senars.js`) runs the
 * emitted form of this file under plain Node. Guarded so importing the
 * subpath never starts the CLI as a side effect.
 */
import { main } from '@senars/bin/senars';
import { runEntrypointIfMain } from '@senars/bin/lib/fatal-error';

runEntrypointIfMain(main, import.meta.url);

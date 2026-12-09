/**
 * I5/X14: shared entrypoint error UX — remediation for known error classes,
 * never a bare stack trace for actionable failures.
 */
import { realpathSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConfigurationError } from '@senars/errors/index';
import { errMsg } from '@senars/util/error';
import { initOtel, shutdownOtel, withSpan } from '@senars/otel/index';

interface Remediation {
  match: (err: unknown) => boolean;
  hint: (err: unknown) => string;
}

const REMEDIATIONS: Remediation[] = [
  {
    match: (err) => err instanceof Error && err.name === 'LMUnavailableError',
    hint: (err) =>
      `${errMsg(err)}\n  Check provider availability, or run 'pnpm doctor' for a connectivity probe.\n  Local model: fetch a GGUF with 'pnpm fetch:model' (resolves into .models/, auto-discovered) or set LM_LLAMACPP_MODEL. LM_OFFLINE=1 skips probes (generation still needs a real provider).`,
  },
  {
    match: (err) => err instanceof ConfigurationError,
    hint: (err) =>
      `${errMsg(err)}\n  Validate your config: 'pnpm config:validate'. Effective settings: 'pnpm status'.`,
  },
];

/** Run a bin entrypoint inside an OTel span with remediation-aware fatal error handling. */
export const runEntrypoint = (main: () => Promise<void>): void => {
  initOtel({ serviceName: `senars-${basename(process.argv[1] ?? 'entrypoint', '.ts')}` });
  const name = `entrypoint.${basename(process.argv[1] ?? 'entrypoint', '.ts')}`;
  withSpan(name, {}, () => main())
    .catch((err: unknown) => {
      const remediation = REMEDIATIONS.find((r) => r.match(err));
      if (remediation) {
        console.error(`\n${remediation.hint(err)}\n`);
      } else {
        console.error(err);
      }
      process.exit(1);
    })
    .finally(() => void shutdownOtel());
};

/**
 * Run `main` only when the calling module is the process entry point, so
 * importing an entrypoint module (e.g. a package subpath) never starts
 * the CLI as a side effect. Comparison is by realpath: bin shims and
 * symlinks resolve to the real file under plain Node.
 */
export const runEntrypointIfMain = (main: () => Promise<void>, moduleUrl: string): void => {
  try {
    if (process.argv[1] === undefined) return;
    if (realpathSync(process.argv[1]) === realpathSync(fileURLToPath(moduleUrl)))
      runEntrypoint(main);
  } catch {
    return;
  }
};

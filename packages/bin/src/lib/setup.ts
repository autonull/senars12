/**
 * Guided first-run setup core (TODO21 area H, Batch 8) — detect, offer the
 * fetch, print plain fixes. `senars setup` is the end-user front door: it
 * probes the configured provider honestly (`lmAvailable` per provider,
 * never inferred from the name), and when no local model answers it either
 * fetches the default GGUF into `.models/` (auto-discovered) or prints the
 * BYO alternatives. All probes and side effects ride injected seams so the
 * whole flow is hermetically testable; the prompt settles on EOF (the
 * Batch 58/7 lesson — a dead stdin must never hang a first run).
 */
import { createInterface } from 'node:readline';
import { resolveLocalModelTargets, type LocalModelTarget } from '@senars/lm/providers/model-fetch';
import type { Readable, Writable } from 'node:stream';

/** Injected detection seams — the real probes live in `lib/diagnostics` + `@senars/lm`. */
export interface SetupProbes {
  /** Embedded llama.cpp: a GGUF configured (`LM_LLAMACPP_MODEL`) or discovered in `.models/`. */
  embedded: () => Promise<{ available: boolean; detail: string }>;
  /** External llama-server reachable on its `/health` endpoint. */
  llamaServer: () => Promise<boolean>;
  /** Ollama daemon probe line (`online, models: …` or the unreachable remedy). */
  ollama: () => Promise<string>;
  /** Honest availability of the *configured* provider (probed, never name-inferred). */
  lmAvailable: () => Promise<boolean>;
  /** The configured provider name. */
  provider: () => string;
  /** The configured model id, when one is set. */
  model: () => string | undefined;
}

export interface SetupReport {
  ready: boolean;
  provider: string;
  model?: string;
  embedded: { available: boolean; detail: string };
  llamaServer: boolean;
  ollama: string;
  remedies: string[];
  nextSteps: string[];
}

/** What a ready machine does next — the first grounded answer is one question away. */
export function setupNextSteps(): string[] {
  return [
    'Start the chat agent and ask your first question:  senars bot',
    'No LM needed for a first derivation:  senars logic prove "parent(john, mary). parent(mary, ann). ancestor(X, Y) :- parent(X, Y). ancestor(X, Y) :- parent(X, Z), ancestor(Z, Y)." "ancestor(john, ann)"',
    'Full diagnostics any time:  senars doctor check',
    'Labeled scripted offline demo (no credentials):  pnpm demo   →   "Try offline demo" in Work',
  ];
}

/**
 * Plain fixes for what is missing, in the order a first-run user hits them:
 * fetch the bundled default model, or bring your own GGUF / llama-server.
 * An embedded model that is present but not the configured provider gets
 * the provider fix instead of a fetch offer.
 */
export function setupRemedies(pick: {
  ready: boolean;
  provider: string;
  embedded: { available: boolean; detail: string };
  llamaServer: boolean;
}): string[] {
  if (pick.ready) return [];
  const remedies: string[] = [];
  if (!pick.embedded.available) {
    remedies.push(
      `No local model was found (embedded llama.cpp: ${pick.embedded.detail}). Fetch the default model into .models/ with:  senars setup --fetch`
    );
    remedies.push(
      'Or bring your own GGUF:  LM_LLAMACPP_MODEL=<path-to.gguf> senars bot   (also auto-discovered when placed in .models/)'
    );
    if (!pick.llamaServer) {
      remedies.push(
        'Or run your own llama-server:  llama-server -m <model.gguf> --host 127.0.0.1 --port 8080   then   LM_LLAMACPP_HOST=http://127.0.0.1:8080 senars bot'
      );
    }
  }
  if (pick.embedded.available) {
    remedies.push(
      `Configured provider "${pick.provider}" is not reachable even though a local model is present. For a fully local run use the embedded default:  LM_PROVIDER=llamacpp-embedded senars bot`
    );
  }
  remedies.push(
    'No credentials or model yet? Run the labeled scripted demo without a provider:  pnpm demo   →   "Try offline demo" in Work'
  );
  return remedies;
}

/** Probe everything once and fold it into one honest report. */
export async function assessSetup(probes: SetupProbes): Promise<SetupReport> {
  const [embedded, llamaServer, ollama, ready] = await Promise.all([
    probes.embedded(),
    probes.llamaServer(),
    probes.ollama(),
    probes.lmAvailable(),
  ]);
  const provider = probes.provider();
  const model = probes.model();
  return {
    ready,
    provider,
    ...(model ? { model } : {}),
    embedded,
    llamaServer,
    ollama,
    remedies: setupRemedies({ ready, provider, embedded, llamaServer }),
    nextSteps: ready ? setupNextSteps() : [],
  };
}

export interface SetupResult {
  report: SetupReport;
  fetched: string[];
  fetchError?: string;
  exitCode: number;
}

/**
 * The setup flow: assess → (fetch when asked/confirmed) → re-assess.
 * Ready exits 0; anything still missing exits 1 with remedies printed by
 * the caller. The prompt seam is only consulted when the caller wired one
 * (interactive TTY) — non-TTY runs diagnose and name `--fetch`, never hang.
 */
export async function runSetup(
  options: { fetch?: boolean; yes?: boolean; model?: string },
  deps: {
    probes: SetupProbes;
    fetchModels?: (targets: LocalModelTarget[]) => Promise<string[]>;
    prompt?: (question: string) => Promise<boolean>;
  }
): Promise<SetupResult> {
  const first = await assessSetup(deps.probes);
  if (first.ready) return { report: first, fetched: [], exitCode: 0 };

  let wantsFetch = Boolean(options.fetch || options.yes);
  if (!wantsFetch && deps.prompt && !first.embedded.available) {
    wantsFetch = await deps.prompt(
      'Fetch the default local model (Gemma GGUF, ~3 GB) into .models/ now? [y/N] '
    );
  }
  if (!wantsFetch || !deps.fetchModels) {
    return { report: first, fetched: [], exitCode: 1 };
  }

  try {
    const fetched = await deps.fetchModels(resolveLocalModelTargets(options.model));
    const report = await assessSetup(deps.probes);
    return { report, fetched, exitCode: report.ready ? 0 : 1 };
  } catch (error) {
    return {
      report: first,
      fetched: [],
      fetchError: error instanceof Error ? error.message : String(error),
      exitCode: 1,
    };
  }
}

/**
 * Yes/No prompt over injected streams, settle-once: the first line wins
 * (`y`/`yes` → true, anything else → false) and EOF/close before an answer
 * settles false. Mirrors the Batch 58 PreferenceCollector contract.
 */
export function promptYesNo(
  question: string,
  input: Readable = process.stdin,
  output: Writable = process.stdout
): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const settle = (value: boolean): void => {
      if (settled) return;
      settled = true;
      rl.close();
      resolve(value);
    };
    const rl = createInterface({ input, output, terminal: false });
    rl.on('line', (line) => settle(/^(y|yes)$/i.test(line.trim())));
    rl.on('close', () => settle(false));
    output.write(question);
  });
}

/**
 * `senars setup` — guided first run (TODO21 area H, Batch 8).
 *
 * Detects the configured LM (embedded GGUF / llama-server / Ollama /
 * cloud credentials), fetches the default local model into `.models/`
 * when asked (`--fetch`/`--yes`, or a TTY yes), and otherwise prints the
 * plain fixes for whatever is missing. Ready exits 0 and names the first
 * grounded answer; still-missing exits 1 — the honest first-run signal.
 * Publishing stays deliberately un-taken (S91): this runs from source or
 * a private tarball channel exactly as the dev tree does.
 */

import { probeLlamaCpp, resolveLMSettings } from '@senars/lm';
import { fetchLocalModels } from '@senars/lm/providers/model-fetch';
import type { CommandModule } from '../lib/cli';
import type { CommonFlags } from '../lib/cli-utils';
import { runCommandModule } from '../lib/cli-utils';
import { createCommandModule, flagHelpers } from '../lib/command-base';
import { probeEmbedded, probeLMAvailability, probeOllama } from '../lib/diagnostics';
import { promptYesNo, runSetup, type SetupProbes } from '../lib/setup';
import { errMsg } from '@senars/util/error';

const sections = createCommandModule(
  {
    name: 'setup',
    description: 'Guided first-run setup: detect a local model, fetch one if missing',
    usage: 'senars setup [options]',
    sections: [
      {
        lines: [
          '--fetch              Fetch the default local model (Gemma GGUF) when none is found',
          '--model <name>       Model to fetch: gemma (default), qwen, all, or an hf:/https: URI',
          '--yes                Same as --fetch, without prompting',
          '--json               Output machine-readable JSON',
        ],
      },
    ],
    examples: [
      'senars setup',
      'senars setup --fetch',
      'senars setup --fetch --model=qwen',
      'senars setup --json',
    ],
  },
  async (_flags: CommonFlags, _positional: string[], rawFlags): Promise<void> => {
    const jsonOutput = flagHelpers.jsonMode(rawFlags);
    const settings = resolveLMSettings();
    const probes: SetupProbes = {
      embedded: () => probeEmbedded(),
      llamaServer: () => probeLlamaCpp(settings.llamacppHost),
      ollama: () => probeOllama(settings.ollamaHost),
      lmAvailable: () => probeLMAvailability(settings),
      provider: () => settings.provider,
      model: () => settings.model,
    };
    const interactive = process.stdin.isTTY === true && process.stdout.isTTY === true;
    const result = await runSetup(
      {
        fetch: flagHelpers.has(rawFlags, '--fetch'),
        yes: flagHelpers.has(rawFlags, '--yes'),
        model: flagHelpers.str(rawFlags, '--model', '') || undefined,
      },
      {
        probes,
        fetchModels: (targets) =>
          fetchLocalModels(targets, {
            onProgress: ({ downloadedSize, totalSize }) => {
              if (!jsonOutput && totalSize > 0)
                process.stdout.write(
                  `\r  fetching… ${((100 * downloadedSize) / totalSize) | 0}%  `
                );
            },
          }),
        ...(interactive && !jsonOutput
          ? { prompt: (question: string) => promptYesNo(question) }
          : {}),
      }
    );

    if (jsonOutput) {
      console.log(
        JSON.stringify(
          {
            ready: result.report.ready,
            provider: result.report.provider,
            ...(result.report.model ? { model: result.report.model } : {}),
            embedded: result.report.embedded,
            llamaServer: result.report.llamaServer,
            ollama: result.report.ollama,
            fetched: result.fetched,
            ...(result.fetchError ? { fetchError: result.fetchError } : {}),
            remedies: result.report.remedies,
            nextSteps: result.report.nextSteps,
          },
          null,
          2
        )
      );
    } else {
      const { report } = result;
      console.log('=== SeNARS setup ===\n');
      console.log(`Provider: ${report.provider}${report.model ? ` / ${report.model}` : ''}`);
      console.log(
        `Embedded llama.cpp: ${report.embedded.available ? '✓ ' : '✗ '}${report.embedded.detail}`
      );
      console.log(`llama-server: ${report.llamaServer ? '✓ reachable' : '✗ not reachable'}`);
      console.log(`Ollama: ${report.ollama}`);
      for (const path of result.fetched) console.log(`\nFetched: ${path}`);
      if (result.fetchError) console.error(`\nFetch failed: ${errMsg(result.fetchError)}`);
      if (report.ready) {
        console.log('\n✓ Ready — a local model answers.');
        for (const step of report.nextSteps) console.log(`  ${step}`);
      } else {
        console.log('\nNot ready yet. Fixes:');
        for (const remedy of report.remedies) console.log(`  ${remedy}`);
      }
    }
    if (result.exitCode !== 0) process.exit(result.exitCode);
  }
);

export const setupModule: CommandModule = { main: sections.main, sections: sections.sections };

runCommandModule(import.meta.url, sections);

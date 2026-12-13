/**
 * `senars model pull` — Pull/download a model.
 */

import type { CommandModule } from '../../lib/cli';
import type { CommonFlags } from '../../lib/cli-utils';
import { runCommandModule } from '../../lib/cli-utils';
import { createCommandModule, flagHelpers, handleErrors } from '../../lib/command-base';
import { envStrOr } from '@senars/config/env';
import {
  fetchLocalModels,
  LOCAL_MODEL_CATALOGUE,
  resolveLocalModelTargets,
} from '@senars/lm/providers/model-fetch';

export const sections = createCommandModule(
  {
    name: 'model pull',
    description: 'Pull/download a model',
    usage: 'senars model pull <model> [options]',
    sections: [
      {
        lines: [
          '<model>                Ollama: model identifier (e.g., llama3.2). Embedded: gemma, qwen, all, or an hf:/https: GGUF URI',
        ],
      },
      {
        lines: [
          '--provider <name>      Provider: ollama (default) or llamacpp-embedded (local .models/ GGUF)',
          '--json                 Output machine-readable JSON',
        ],
      },
    ],
    examples: [
      'senars model pull llama3.2',
      'senars model pull gemma --provider llamacpp-embedded',
      'senars setup --fetch',
    ],
  },
  async (flags: CommonFlags, positional: string[], rawFlags): Promise<void> => {
    await handleErrors(
      async () => {
        const jsonOutput = flagHelpers.jsonMode(rawFlags);
        const model = positional[0];
        const provider = flagHelpers.str(rawFlags, '--provider', 'ollama');

        if (!model) {
          console.error('Error: <model> argument required');
          process.exit(1);
        }

        let result: {
          success: boolean;
          model: string;
          provider: string;
          path?: string;
          error?: string;
        };

        if (provider === 'llamacpp-embedded' || provider === 'embedded') {
          try {
            const targets = resolveLocalModelTargets(model);
            const paths = await fetchLocalModels(targets);
            result = {
              success: true,
              model,
              provider: 'llamacpp-embedded',
              path: paths.join(', '),
            };
          } catch (e) {
            result = {
              success: false,
              model,
              provider: 'llamacpp-embedded',
              error: `${String(e)} — check network access to huggingface.co, or run \`senars setup\` for guided fixes (catalogue: ${Object.keys(LOCAL_MODEL_CATALOGUE).join(', ')})`,
            };
          }
        } else if (provider === 'ollama') {
          try {
            const host = envStrOr('http://localhost:11434', 'OLLAMA_HOST');
            const response = await fetch(`${host}/api/pull`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name: model, stream: false }),
              signal: AbortSignal.timeout(300000), // 5 min timeout
            });

            if (response.ok) {
              result = { success: true, model, provider: 'ollama' };
            } else {
              const err = await response.text();
              result = { success: false, model, provider: 'ollama', error: err };
            }
          } catch (e) {
            result = {
              success: false,
              model,
              provider: 'ollama',
              error: `${String(e)} — is ollama running? Start it (https://ollama.com) or use the embedded path: set LM_LLAMACPP_MODEL or run \`senars setup --fetch\``,
            };
          }
        } else {
          result = { success: false, model, provider, error: `Unknown provider: ${provider}` };
        }

        if (jsonOutput) {
          console.log(JSON.stringify(result, null, 2));
        } else if (result.success) {
          console.log(`✓ Pulled ${model} from ${provider}`);
        } else {
          console.error(`✗ Failed to pull ${model}: ${result.error}`);
          process.exit(1);
        }
      },
      flags,
      'model pull'
    );
  }
);

export const modelPullModule: CommandModule = { main: sections.main, sections: sections.sections };

runCommandModule(import.meta.url, sections);

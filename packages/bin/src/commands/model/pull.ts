/**
 * `senars model pull` — Pull/download a model.
 */

import type { CommandModule } from '../../lib/cli';
import type { CommonFlags } from '../../lib/cli-utils';
import { runCommandModule } from '../../lib/cli-utils';
import { createJsonCommand, flagHelpers } from '../../lib/command-base';
import { callOllamaApi, type ModelActionResult } from './ollama-api';
import {
  fetchLocalModels,
  LOCAL_MODEL_CATALOGUE,
  resolveLocalModelTargets,
} from '@senars/lm/providers/model-fetch';

export const sections = createJsonCommand(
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
  async (flags: CommonFlags, positional: string[], rawFlags, jsonOutput): Promise<void> => {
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
      result = await callOllamaApi(
        '/api/pull',
        'POST',
        { name: model, stream: false },
        300000,
        model
      );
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
  }
);

export const modelPullModule: CommandModule = { main: sections.main, sections: sections.sections };

runCommandModule(import.meta.url, sections);

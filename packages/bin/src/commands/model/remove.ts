/**
 * `senars model remove` — Remove a model.
 */

import type { CommandModule } from '../../lib/cli';
import type { CommonFlags } from '../../lib/cli-utils';
import { runCommandModule } from '../../lib/cli-utils';
import { createJsonCommand, flagHelpers } from '../../lib/command-base';
import { callOllamaApi, type ModelActionResult } from './ollama-api';

export const sections = createJsonCommand(
  {
    name: 'model remove',
    description: 'Remove a model',
    usage: 'senars model remove <model> [options]',
    sections: [
      { lines: ['<model>                Model identifier to remove'] },
      {
        lines: [
          '--provider <name>      Provider: ollama (default: ollama)',
          '--json                 Output machine-readable JSON',
          '--yes                  Skip confirmation prompt',
        ],
      },
    ],
    examples: [
      'senars model remove llama3.2',
      'senars model remove qwen2.5:7b --provider ollama --yes',
    ],
  },
  async (flags: CommonFlags, positional: string[], rawFlags, jsonOutput): Promise<void> => {
    const model = positional[0];
    const provider = flagHelpers.str(rawFlags, '--provider', 'ollama');
    const yes = flagHelpers.has(rawFlags, '--yes');

    if (!model) {
      console.error('Error: <model> argument required');
      process.exit(1);
    }

    if (!yes && !jsonOutput) {
      // In a real CLI, we'd prompt for confirmation
      // For now, just warn
      console.warn(
        `Warning: This will remove ${model} from ${provider}. Use --yes to confirm.`
      );
      process.exit(1);
    }

    let result: ModelActionResult;

    if (provider === 'ollama') {
      result = await callOllamaApi('/api/delete', 'DELETE', { name: model }, 30000, model);
    } else {
      result = { success: false, model, provider, error: `Unknown provider: ${provider}` };
    }

    if (jsonOutput) {
      console.log(JSON.stringify(result, null, 2));
    } else if (result.success) {
      console.log(`✓ Removed ${model} from ${provider}`);
    } else {
      console.error(`✗ Failed to remove ${model}: ${result.error}`);
      process.exit(1);
    }
  }
);

export const modelRemoveModule: CommandModule = {
  main: sections.main,
  sections: sections.sections,
};

runCommandModule(import.meta.url, sections);

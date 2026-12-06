import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';
import type { Flags } from '@senars/util/cli';
import { type ConceptForgeResult, forgeConcepts, recordSelection } from '../concept-forge.js';
import { fail } from './helpers.js';

async function cmdConceptForge(flags: Flags): Promise<number> {
  const text = flags.positional.join(' ') || flags.str('--text', '');
  const interactive = flags.bool('--interactive') || flags.bool('-i');

  if (!text && !interactive) {
    return fail('Error: --text required or use --interactive mode');
  }

  if (interactive) {
    return runInteractiveMode();
  }

  // Single-shot mode
  console.log(`🔮 Concept Forging: "${text}"\n`);
  const result = await forgeConcepts({ ambiguousText: text });
  printInterpretations(result);

  console.log('\nUse --interactive to select an interpretation and send RLFP rewards.');
  return 0;
}

async function runInteractiveMode(): Promise<number> {
  console.log('\n🔮 Concept Forging — Interactive Mode');
  console.log('Enter ambiguous text, or ".exit" to quit\n');

  const rl = createInterface({ input: stdin, output: stdout, prompt: 'forge> ' });
  rl.prompt();

  for await (const line of rl) {
    const input = line.trim();
    if (!input) {
      rl.prompt();
      continue;
    }
    if (input === '.exit' || input === '.quit') {
      rl.close();
      break;
    }

    const result = await forgeConcepts({ ambiguousText: input });
    printInterpretations(result);

    // Ask for selection
    console.log('\nSelect interpretation (1-3), or "n" for none:');
    const selection = await new Promise<string>((resolve) => {
      rl.question('> ', resolve);
    });

    const idx = parseInt(selection.trim(), 10) - 1;
    if (!isNaN(idx) && idx >= 0 && idx < result.interpretations.length) {
      await recordSelection(result, idx);
      console.log(
        `✅ Selected: ${result.interpretations[idx].id} (confidence: ${result.interpretations[idx].confidence})`
      );
      console.log(
        `   RLFP rewards sent: +${result.interpretations[idx].confidence.toFixed(2)} for selection, negative for others\n`
      );
    } else {
      console.log('⏭️  Skipped - no selection recorded\n');
    }

    rl.prompt();
  }

  return 0;
}

function printInterpretations(result: ConceptForgeResult): void {
  console.log(`Found ${result.interpretations.length} interpretation(s):\n`);

  for (let i = 0; i < result.interpretations.length; i++) {
    const interp = result.interpretations[i];
    console.log(`  ${i + 1}. [${interp.id}] ${interp.narsese}`);
    console.log(
      `     Confidence: ${(interp.confidence * 100).toFixed(0)}% | SourceQuality: ${(interp.sourceQuality * 100).toFixed(0)}%`
    );
    console.log(`     Reasoning: ${interp.reasoning}\n`);
  }
}

export const conceptForgeCommand = {
  name: 'concept-forge',
  description: 'Resolve ambiguous NL to Narsese interpretations (human-in-the-loop)',
  usage: 'senars observe concept-forge --text "<text>" [--interactive]',
  execute: cmdConceptForge,
};

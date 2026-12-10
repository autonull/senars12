/**
 * `senars bot` — interactive CLI-first agent REPL.
 *
 * The REPL implementation lives in `../bot/index.ts`; this module registers
 * it in the command manifest so tarball users (`npx senars bot`) reach the
 * same chat path as `pnpm bot` in a checkout.
 */

import type { CommandModule } from '../lib/cli';
import type { HelpSection } from '../lib/cli-utils';
import { standardSections } from '../lib/cli-utils';

export const sections: HelpSection[] = [
  standardSections.usage('senars bot', 'Interactive CLI-first agent (REPL chat)'),
  {
    title: 'Options',
    lines: ['Interactive REPL — type `.help` inside for commands, or just chat; `/exit` quits.'],
  },
  standardSections.examples(['senars bot']),
];

export const botModule: CommandModule = {
  main: async () => {
    // Lazy: the bot runtime graph loads only when bot actually runs, so
    // `senars bot --help` pays no runtime cost (TODO17 S3 pattern).
    const { main: botMain } = await import('../bot/index.js');
    // Bot main re-parses process.argv and treats ANY positional as one-shot
    // Narsese (`isOneShot`); via the manifest the dispatch token `bot` would
    // be eaten as input. Strip exactly that token for the call.
    const idx = process.argv.indexOf('bot', 2);
    if (idx > 1) process.argv.splice(idx, 1);
    try {
      await botMain();
    } finally {
      if (idx > 1) process.argv.splice(idx, 0, 'bot');
    }
  },
  sections,
};

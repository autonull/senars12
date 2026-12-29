/**
 * Parser translation protocol (TODO32 D4): the client parser chain asks the
 * engine's configured LM to translate plain language into a formal task
 * proposal. The result is a proposal only — admission still runs through the
 * gates on the client's submit path.
 */
import { nonEmpty, unitInterval } from '@senars/config/boundary';
import { z } from 'zod';
import { msg } from './envelope';

export const ParserTranslateMsg = msg('parser.translate', {
  requestId: nonEmpty,
  text: nonEmpty.max(10000),
});

export const ParserTranslateResultMsg = msg('parser.translate.result', {
  requestId: nonEmpty,
  ok: z.boolean(),
  provider: z.string().optional(),
  rejection: z.string().optional(),
  message: z.string().optional(),
  candidates: z.array(
    z.object({
      narsese: nonEmpty,
      taskType: z.enum(['belief', 'question', 'goal', 'command']),
      confidence: unitInterval.optional(),
    })
  ),
});

export type ParserTranslate = z.infer<typeof ParserTranslateMsg>;
export type ParserTranslateResult = z.infer<typeof ParserTranslateResultMsg>;

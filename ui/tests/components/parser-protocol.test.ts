import { IncomingFromClient, IncomingFromServer } from '@senars/core';
import { describe, expect, it } from 'vitest';
import {
  awaitParserTranslation,
  settleParserTranslation,
} from '../../src/client/core/parser-channel';

describe('parser translation protocol', () => {
  it('accepts the translation request and result frames', () => {
    const request = IncomingFromClient.safeParse({
      type: 'parser.translate',
      requestId: 'parse-1',
      text: 'robins are birds',
    });
    expect(request.success).toBe(true);

    const result = IncomingFromServer.safeParse({
      type: 'parser.translate.result',
      requestId: 'parse-1',
      ok: true,
      provider: 'mock',
      candidates: [{ narsese: '<robins --> birds>.', taskType: 'belief', confidence: 0.9 }],
    });
    expect(result.success).toBe(true);
  });

  it('correlates a request id with its result', async () => {
    const { requestId, result } = awaitParserTranslation();
    settleParserTranslation({
      type: 'parser.translate.result',
      requestId,
      ok: true,
      provider: 'mock',
      candidates: [{ narsese: '<a --> b>.', taskType: 'belief', confidence: 0.9 }],
    });
    await expect(result).resolves.toMatchObject({
      requestId,
      ok: true,
      candidates: [{ narsese: '<a --> b>.' }],
    });
  });

  it('resolves null when aborted', async () => {
    const controller = new AbortController();
    const { result } = awaitParserTranslation(controller.signal);
    controller.abort();
    await expect(result).resolves.toBeNull();
  });
});

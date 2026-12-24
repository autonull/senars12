/** Peer delegation exchange and NAR delegation peer. */

import type { CognitiveTaskDelegation, CognitiveTaskResult, DelegationPeer } from '@senars/cooperation/delegation';
import type { NAR } from '@senars/nar/core';
import { Truth } from '@senars/kernel/truth';
import { SOURCE_QUALITY_CONFIDENCE } from '@senars/schemas';
import { deadline } from '@senars/util/async';
import { errMsg } from '@senars/util/error';
import { parseJsonOr } from '@senars/util/fs';

/** How long a peer has to answer a delegated cognitive task before it is abandoned. */
const DELEGATION_TIMEOUT_MS = 30_000;

/** What a delegated exchange resolves with: a grounded answer or a named failure. */
export interface DelegationOutcome {
  truth?: Truth;
  confidence?: number;
  error?: string;
}

/** The socket surface the delegation exchange needs — the `ws` client satisfies it; tests fake it. */
export interface DelegationSocket {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  on(event: string, listener: (...args: any[]) => void): unknown;
  send(data: string): void;
  close(): void;
}

/**
 * One peer-delegation exchange over an already-opening socket: send the
 * delegation on open, apply the result to `nar` when it lands, settle with
 * the outcome (or the deadline). Extracted from `delegate` for hermetic
 * tests of the settle paths.
 */
export const delegateOverSocket = (
  ws: DelegationSocket,
  request: { taskId: string; taskType: string; term: string; callbackEndpoint: string },
  task: { term: string },
  nar: Pick<NAR, 'input' | 'run' | 'ask'> | undefined,
  timeoutMs: number = DELEGATION_TIMEOUT_MS
): Promise<DelegationOutcome> =>
  new Promise((resolve) => {
    // Settle exactly once, by whichever path wins: grounded result, named
    // failure, socket error, peer close, or the deadline. The old wiring
    // disarmed the deadline at message start (so a rejecting nar.input
    // floated unhandled and hung forever), disarmed-without-resolving on
    // close (a clean peer close hung forever), and re-applied derivations
    // on a repeat result message (S86 audit).
    let settled = false;
    let resultSeen = false;
    const settle = (outcome: DelegationOutcome, closeSocket = false): void => {
      if (settled) return;
      settled = true;
      disarmDeadline();
      if (closeSocket) ws.close();
      resolve(outcome);
    };
    const disarmDeadline = deadline(timeoutMs, () => {
      settle({ error: 'Delegation timeout' }, true);
    });
    ws.on('open', () => {
      try {
        const delegation = {
          type: 'cognitive-delegation',
          delegation: {
            taskId: request.taskId,
            taskType: request.taskType,
            narseseContext: request.term,
            callbackEndpoint: request.callbackEndpoint,
          },
        };
        ws.send(JSON.stringify(delegation));
      } catch (error) {
        settle({ error: `Delegation send failed: ${errMsg(error)}` });
      }
    });
    ws.on('message', async (data) => {
      if (settled) return;
      try {
        const outer = parseJsonOr<{ type?: string; result?: any; data?: unknown }>(
          data.toString(),
          {}
        );
        // WSConnection replies ride the {type:'message', data:'<json>'} envelope.
        const message =
          outer.type === 'message' && typeof outer.data === 'string'
            ? parseJsonOr<{ type?: string; result?: any }>(outer.data, {})
            : outer;
        if (message.type === 'cognitive-delegation-result' && message.result) {
          // A repeat result (even while the first is still being applied)
          // must not re-apply the same derivations.
          if (resultSeen) return;
          resultSeen = true;
          const result = message.result;
          if (result.success && result.resultNarsese?.length > 0) {
            if (nar) {
              for (const termStr of result.resultNarsese) {
                await nar.input(termStr, 'belief', Truth.create(1.0, 0.5));
              }
              await nar.run(3);
              const answer = await nar.ask(task.term);
              if (answer?.truth) {
                settle(
                  {
                    truth: answer.truth,
                    confidence: Truth.expectation(answer.truth),
                  },
                  true
                );
                return;
              }
            }
            settle({ truth: Truth.create(1.0, SOURCE_QUALITY_CONFIDENCE.PEER_AGENT) }, true);
          } else {
            settle({ error: result.error ?? 'Delegation failed' }, true);
          }
        }
      } catch (error) {
        settle({ error: `Delegation result failed: ${errMsg(error)}` }, true);
      }
    });
    ws.on('error', (err) => {
      settle({ error: `WebSocket error: ${err.message}` });
    });
    ws.on('close', () => {
      settle({ error: 'Delegation connection closed' });
    });
  });

/** Delegation peer that executes LM rules using the local NAR's LM service. */
export class NARDelegationPeer implements DelegationPeer {
  constructor(private readonly nar: NAR) {}

  async executeTask(delegation: CognitiveTaskDelegation): Promise<CognitiveTaskResult> {
    const { taskId, taskType, narseseContext } = delegation;

    try {
      const processor = this.nar.getProcessor();
      const rule = processor.getModelRule(taskType);

      if (!rule) {
        return { taskId, resultNarsese: [], success: false, error: `Rule ${taskType} not found` };
      }

      if (taskType === 'lm-curiosity-question' && narseseContext.includes('?what')) {
        const answer = await this.nar.ask(narseseContext);
        if (answer?.answer) {
          return {
            taskId,
            resultNarsese: [answer.answer.toString()],
            success: true,
          };
        }
      }

      const { termParser } = await import('@senars/terms');
      const goalTerm = termParser.parse(narseseContext);

      const tasks = await rule.apply(goalTerm);

      if (tasks && tasks.length > 0) {
        const resultTerms = tasks.map((t) => t.term.toString());
        return {
          taskId,
          resultNarsese: resultTerms,
          success: true,
        };
      }

      return { taskId, resultNarsese: [], success: false, error: 'No candidates generated' };
    } catch (error) {
      return {
        taskId,
        resultNarsese: [],
        success: false,
        error: errMsg(error),
      };
    }
  }
}

import type { Game, GameOutcome, Perception } from '../Game';
import { GameBase, type GameConfig } from '../GameBase';
import { isNarsese } from '@senars/util/text';

/** Bounded computable-stimulus shape — parity with the MeTTa arithmetic extractor (N13-S3): one binary numeric op, date/range lookarounds excluded. */
const COMPUTABLE_STIMULUS = /(?<![\d.\-])-?\d+(?:\.\d+)?\s*[+\-*/%]\s*-?\d+(?:\.\d+)?(?![\d.\-])/;

/** Interrogative openers for prose questions lacking a `?` (e.g. `What is 2+2`). */
const INTERROGATIVE_OPENER = /^(?:what|why|how|when|where|who|whom|whose|which)\b/i;

/** Egress outcome of the exchange being scored (groundedness gate verdict). */
export interface EgressSignal {
  grounded?: boolean;
  score?: number;
}

export interface ConversationState {
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  pendingResponse?: string;
  pendingEgress?: EgressSignal;
  userIntent?: string;
  openTasks: string[];
}

export interface ConversationAction {
  type: 'acknowledge' | 'clarify' | 'answer' | 'defer' | 'tool_use';
  content?: string;
  toolName?: string;
  toolArgs?: Record<string, unknown>;
}

export class ConversationGame extends GameBase<ConversationState, ConversationAction> {
  private _state: ConversationState = {
    history: [],
    openTasks: [],
  };

  constructor(config: GameConfig = {}) {
    super(config.id ?? 'conversation', config);
  }

  protected override getInitialState(): ConversationState {
    return { history: [], openTasks: [] };
  }

  protected override getStateId(state: ConversationState): string {
    return `conv-${state.history.length}`;
  }

  override step(action: ConversationAction | string): GameOutcome {
    this.incrementStep();
    // String actions arrive from GameFocus ticks (parseAction passes the negotiated
    // action name through): score them without appending to history — in the bot
    // path the transcript is owned by the chat loop, and this game is its shadow
    // perception. Object actions (direct training use) append as before.
    const normalized: ConversationAction =
      typeof action === 'string' ? { type: action as ConversationAction['type'] } : action;
    const append = (content: string): void => {
      if (typeof action !== 'string') this._state.history.push({ role: 'assistant', content });
    };
    // Egress-grounded credit: a rejected narration earns no reward however
    // good the action looked; a scored verdict scales the action's base.
    // No signal (no gate on this path, direct training use) keeps base rewards.
    const egress = this._state.pendingEgress;
    const factor = !egress
      ? 1
      : egress.grounded === false
        ? 0
        : Math.min(1, Math.max(0, egress.score ?? 1));
    const info = (actionType: string, extra?: Record<string, unknown>) => ({
      actionType,
      ...(egress ? { egress } : {}),
      ...extra,
    });
    switch (normalized.type) {
      case 'acknowledge':
        append(normalized.content ?? 'Understood.');
        return { reward: 0.5 * factor, terminal: false, info: info('acknowledge') };
      case 'clarify':
        append(normalized.content ?? 'Could you clarify?');
        return { reward: 0.3 * factor, terminal: false, info: info('clarify') };
      case 'answer':
        append(normalized.content ?? 'Answer.');
        return { reward: 1.0 * factor, terminal: false, info: info('answer') };
      case 'defer':
        append(normalized.content ?? 'I need to think about this.');
        return { reward: 0.1 * factor, terminal: false, info: info('defer') };
      case 'tool_use':
        append(`Using tool: ${normalized.toolName}`);
        return {
          reward: 0.7 * factor,
          terminal: false,
          info: info('tool_use', { tool: normalized.toolName }),
        };
      default:
        return { reward: 0, terminal: false, info: info('unknown') };
    }
  }

  override isTerminal(_state: ConversationState): boolean {
    return false; // Conversation games don't naturally terminate
  }

  override legalActions(_state: ConversationState): ConversationAction[] {
    return [{ type: 'acknowledge' }, { type: 'clarify' }, { type: 'answer' }, { type: 'defer' }];
  }

  override state(): ConversationState {
    return {
      history: [...this._state.history],
      pendingResponse: this._state.pendingResponse,
      pendingEgress: this._state.pendingEgress,
      userIntent: this._state.userIntent,
      openTasks: [...this._state.openTasks],
    };
  }

  override observe(): Perception {
    const lastUserMsg = this._state.history
      .slice()
      .reverse()
      .find((m: { role: string }) => m.role === 'user');
    const lastAssistantMsg = this._state.history
      .slice()
      .reverse()
      .find((m: { role: string }) => m.role === 'assistant');

    // Utterance shape (N13 perception residual): the manifold/LM judges over
    // these features, so same-length utterances of different kinds must not
    // collide into one perception — lengths alone made an arithmetic
    // question indistinguishable from a greeting.
    const lastUserText = lastUserMsg?.content.trim() ?? '';
    const lastUserIsNarsese = isNarsese(lastUserText);
    const features: Record<string, number> = {
      historyLength: this._state.history.length,
      hasPendingResponse: this._state.pendingResponse ? 1 : 0,
      openTasksCount: this._state.openTasks.length,
      lastUserLength: lastUserMsg?.content.length ?? 0,
      lastAssistantLength: lastAssistantMsg?.content.length ?? 0,
      lastUserWords: lastUserText ? lastUserText.split(/\s+/).length : 0,
      lastUserIsQuestion:
        /(?:\?|？)$/.test(lastUserText) || INTERROGATIVE_OPENER.test(lastUserText) ? 1 : 0,
      lastUserIsNarsese: lastUserIsNarsese ? 1 : 0,
      lastUserIsGoal: lastUserIsNarsese && lastUserText.endsWith('!') ? 1 : 0,
      lastUserIsComputable: COMPUTABLE_STIMULUS.test(lastUserText) ? 1 : 0,
    };

    return {
      stateId: this.getStateId(this.state()),
      features,
      confidence: 1.0,
      terminal: false,
    };
  }

  override reset(): ConversationState {
    this._state = { history: [], openTasks: [] };
    this.stepCount = 0;
    return this.getInitialState();
  }

  addUserMessage(content: string): void {
    this._state.history.push({ role: 'user', content });
  }

  addAssistantMessage(content: string): void {
    this._state.history.push({ role: 'assistant', content });
  }

  setPendingResponse(response: string): void {
    this._state.pendingResponse = response;
  }

  clearPendingResponse(): void {
    this._state.pendingResponse = undefined;
  }

  setPendingEgress(egress: EgressSignal): void {
    this._state.pendingEgress = egress;
  }

  clearPendingEgress(): void {
    this._state.pendingEgress = undefined;
  }

  addOpenTask(task: string): void {
    this._state.openTasks.push(task);
  }

  completeOpenTask(task: string): void {
    this._state.openTasks = this._state.openTasks.filter((t) => t !== task);
  }
}

export function createConversationGame(config: GameConfig = {}): ConversationGame {
  return new ConversationGame(config);
}

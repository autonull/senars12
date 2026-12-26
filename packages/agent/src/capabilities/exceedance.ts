import { adaptiveDefaults, type AdaptiveConfig } from '@senars/config/adaptive';

export interface SourcePatch {
  readonly file: string;
  readonly contents: string;
}

export interface ShadowCiResult {
  readonly ok: boolean;
  readonly diff?: string;
  readonly passed?: number;
  readonly failed?: number;
  readonly total?: number;
  readonly typecheckPassed?: boolean;
  readonly lintPassed?: boolean;
  readonly error?: string;
}

export class ExceedanceLimitError extends Error {
  constructor(
    readonly code: 'ROLE' | 'LIMIT' | 'TASK' | 'DISABLED',
    message: string
  ) {
    super(message);
    this.name = 'ExceedanceLimitError';
  }
}

export type FeedbackRating = 'up' | 'down';

export interface LearningFeedback {
  readonly id: string;
  readonly at: number;
  readonly runId?: string;
  readonly rating: FeedbackRating;
  readonly note?: string;
}

export interface ImprovementProposal {
  readonly id: string;
  readonly at: number;
  readonly kind: 'prompt' | 'config' | 'component';
  readonly title: string;
  readonly rationale: string;
  readonly confidence: number;
  readonly status: 'proposed' | 'applied' | 'rejected';
  readonly evidence: string[];
  readonly patch?: SourcePatch;
  readonly shadow?: ShadowCiResult;
}

export interface LearningStats {
  readonly feedback: number;
  readonly proposed: number;
  readonly applied: number;
  readonly rejected: number;
}

export interface LearningQueueOptions {
  readonly maxProposals?: number;
  readonly minConfidence?: number;
  readonly now?: () => number;
  readonly id?: () => string;
}

const feedbackKind = (note: string): ImprovementProposal['kind'] => {
  if (/tool|component|skill|plugin/i.test(note)) return 'component';
  if (/config|timeout|budget|memory|model|limit/i.test(note)) return 'config';
  return 'prompt';
};

/** Audited preference capture and bounded improvement proposals (F11). */
export function createLearningQueue(options: LearningQueueOptions = {}) {
  const cfg = { ...adaptiveDefaults.learning, ...options };
  const feedback: LearningFeedback[] = [];
  const proposals: ImprovementProposal[] = [];
  const newId = options.id ?? (() => `fb-${feedback.length + proposals.length}-${Math.random().toString(36).slice(2, 8)}`);

  return {
    recordFeedback(input: {
      runId?: string;
      rating: FeedbackRating;
      note?: string;
    }): { feedback: LearningFeedback; proposal?: ImprovementProposal } {
      const note = input.note?.trim().slice(0, 500) || undefined;
      const entry: LearningFeedback = {
        id: newId(),
        at: options.now?.() ?? Date.now(),
        rating: input.rating,
        ...(input.runId ? { runId: input.runId } : {}),
        ...(note ? { note } : {}),
      };
      feedback.push(entry);
      if (feedback.length > cfg.maxProposals * 2) feedback.shift();
      const down = feedback.filter((f) => f.rating === 'down' && (!input.runId || f.runId === input.runId));
      const confidence = Math.min(1, 0.5 + down.length * 0.2 + (note ? 0.1 : 0));
      let proposal: ImprovementProposal | undefined;
      if (input.rating === 'down' && (note || down.length >= 2) && confidence >= cfg.minConfidence) {
        const kind = feedbackKind(note ?? '');
        proposal = {
          id: `prop-${entry.id}`,
          at: entry.at,
          kind,
          title: `Improve ${kind} from feedback`,
          rationale: note ?? `Repeated negative feedback (${down.length})`,
          confidence: Math.round(confidence * 100) / 100,
          status: 'proposed',
          evidence: down.slice(-4).map((f) => f.id),
        };
        proposals.push(proposal);
        if (proposals.length > cfg.maxProposals) proposals.shift();
      }
      return { feedback: entry, proposal };
    },
    addProposal(input: {
      kind: ImprovementProposal['kind'];
      title: string;
      rationale: string;
      confidence?: number;
      evidence?: readonly string[];
      patch?: SourcePatch;
      shadow?: ShadowCiResult;
    }): ImprovementProposal {
      const at = options.now?.() ?? Date.now();
      const proposal: ImprovementProposal = {
        id: `prop-${newId()}`,
        at,
        kind: input.kind,
        title: input.title.slice(0, 200),
        rationale: input.rationale.slice(0, 500),
        confidence: Math.round((input.confidence ?? 0.9) * 100) / 100,
        status: 'proposed',
        evidence: [...(input.evidence ?? [])],
        ...(input.patch ? { patch: input.patch } : {}),
        ...(input.shadow ? { shadow: input.shadow } : {}),
      };
      proposals.push(proposal);
      if (proposals.length > cfg.maxProposals) proposals.shift();
      return proposal;
    },
    attachShadow(id: string, result: ShadowCiResult): ImprovementProposal | undefined {
      const proposal = proposals.find((p) => p.id === id);
      if (!proposal) return undefined;
      const updated = { ...proposal, shadow: result };
      proposals[proposals.indexOf(proposal)] = updated;
      return updated;
    },
    proposals(): readonly ImprovementProposal[] {
      return [...proposals];
    },
    decide(id: string, decision: 'apply' | 'reject'): ImprovementProposal | undefined {
      const proposal = proposals.find((p) => p.id === id);
      if (!proposal || proposal.status !== 'proposed') return proposal;
      const updated: ImprovementProposal = {
        ...proposal,
        status: decision === 'apply' ? 'applied' : 'rejected',
      };
      proposals[proposals.indexOf(proposal)] = updated;
      return updated;
    },
    stats(): LearningStats {
      return {
        feedback: feedback.length,
        proposed: proposals.filter((p) => p.status === 'proposed').length,
        applied: proposals.filter((p) => p.status === 'applied').length,
        rejected: proposals.filter((p) => p.status === 'rejected').length,
      };
    },
  };
}

export const DELEGATION_ROLES = ['researcher', 'critic', 'executor'] as const;
export type DelegationRole = (typeof DELEGATION_ROLES)[number];

export interface DelegationPlan {
  readonly parentId: string;
  readonly childId: string;
  readonly role: DelegationRole;
  readonly task: string;
  readonly depth: number;
  readonly maxSteps: number;
  readonly instruction: string;
}

export interface DelegationPlannerOptions {
  readonly maxChildren?: number;
  readonly maxDepth?: number;
  readonly maxStepsPerChild?: number;
  readonly id?: () => string;
}

/** Bounded role-based child-run planner (F12); rejects excess depth, children and roles. */
export function createDelegationPlanner(options: DelegationPlannerOptions = {}) {
  const cfg = { ...adaptiveDefaults.delegation, ...options };
  return {
    plan(input: {
      parentId: string;
      role: string;
      task: string;
      depth?: number;
      childCount?: number;
    }): DelegationPlan {
      if (!DELEGATION_ROLES.includes(input.role as DelegationRole)) {
        throw new ExceedanceLimitError('ROLE', `Unknown delegation role '${input.role}'`);
      }
      const task = input.task.trim().slice(0, 1000);
      if (!task) throw new ExceedanceLimitError('TASK', 'Delegation task must not be empty');
      const depth = input.depth ?? 0;
      const childCount = input.childCount ?? 0;
      if (depth >= cfg.maxDepth) {
        throw new ExceedanceLimitError('LIMIT', `Delegation depth limit ${cfg.maxDepth} reached`);
      }
      if (childCount >= cfg.maxChildren) {
        throw new ExceedanceLimitError('LIMIT', `Delegation child limit ${cfg.maxChildren} reached`);
      }
      const role = input.role as DelegationRole;
      return {
        parentId: input.parentId,
        childId: (options.id ?? (() => `child-${Math.random().toString(36).slice(2, 10)}`))(),
        role,
        task,
        depth,
        maxSteps: cfg.maxStepsPerChild,
        instruction: `[${role.toUpperCase()} DELEGATION] ${task}`,
      };
    },
  };
}

export interface NalPremise {
  readonly statement: string;
  readonly truth?: { readonly f: number; readonly c: number };
}

export interface NalTransformResult {
  readonly rule: 'deduce' | 'revise';
  readonly derived: string;
  readonly truth: { readonly f: number; readonly c: number };
  readonly evidence: string[];
}

const STATEMENT = /^\s*(<\S+\s*-->\s*\S+>)\s*(?:\((\d*\.?\d+)\s*,\s*(\d*\.?\d+)\))?\s*\.?\s*$/;
const parsePremise = (raw: string): { term: string; f: number; c: number } => {
  const match = STATEMENT.exec(raw);
  if (!match) throw new ExceedanceLimitError('TASK', `Invalid NAL inheritance statement '${raw}'`);
  const f = match[2] === undefined ? 1 : Number(match[2]);
  const c = match[3] === undefined ? 1 : Number(match[3]);
  if (f < 0 || f > 1 || c <= 0 || c > 1) {
    throw new ExceedanceLimitError('TASK', `Truth values out of range in '${raw}'`);
  }
  return { term: match[1]!.replace(/\s+/g, ''), f, c };
};

const round6 = (value: number): number => Math.round(value * 1e6) / 1e6;

/** Deterministic NAL evidence transformation: deduction chain or truth revision. */
export function transformNalEvidence(
  premises: readonly string[],
  rule: 'deduce' | 'revise' = 'deduce'
): NalTransformResult {
  if (premises.length !== 2) {
    throw new ExceedanceLimitError('TASK', 'NAL transformation requires exactly two premises');
  }
  const [a, b] = premises.map(parsePremise) as [
    { term: string; f: number; c: number },
    { term: string; f: number; c: number },
  ];
  const evidence = premises.map((p) => p.trim());
  if (rule === 'revise') {
    const f = round6((a.c * a.f + b.c * b.f) / (a.c + b.c));
    const c = round6(a.c + b.c - a.c * b.c);
    return { rule, derived: a.term, truth: { f, c }, evidence };
  }
  const [, left, right] = /^<(\S+)-->(\S+)>$/.exec(a.term) ?? [];
  const [, nextLeft, nextRight] = /^<(\S+)-->(\S+)>$/.exec(b.term) ?? [];
  if (!left || !right || !nextLeft || !nextRight || right !== nextLeft) {
    throw new ExceedanceLimitError('TASK', 'Deduction requires <A --> B> and <B --> C>');
  }
  return {
    rule,
    derived: `<${left}-->${nextRight}>`,
    truth: { f: round6(a.f * b.f), c: round6(a.c * b.c) },
    evidence,
  };
}

export interface CognitionOpsOptions {
  readonly maxChars?: number;
  readonly mettaTool?: boolean;
  readonly nalTransformation?: boolean;
  readonly evaluateMetta?: (query: string) => Promise<string>;
}

/** Optional bounded MeTTa tool and NAL evidence transformation (Stage C). */
export function createCognitionOps(options: CognitionOpsOptions = {}) {
  const cfg = { ...adaptiveDefaults.cognition, ...options };
  const bound = (value: string): string => {
    if (value.length > cfg.maxChars) {
      throw new ExceedanceLimitError('TASK', `Cognition input exceeds ${cfg.maxChars} chars`);
    }
    return value;
  };
  return {
    async evalMetta(query: string): Promise<{ query: string; result?: string; error?: string }> {
      if (!cfg.mettaTool) throw new ExceedanceLimitError('DISABLED', 'MeTTa tool disabled');
      const q = bound(query).trim();
      if (!q) return { query: q, error: 'Empty MeTTa query' };
      try {
        return { query: q, result: cfg.evaluateMetta ? await cfg.evaluateMetta(q) : undefined };
      } catch (error) {
        return { query: q, error: error instanceof Error ? error.message : String(error) };
      }
    },
    transformNal(premises: readonly string[], rule: 'deduce' | 'revise' = 'deduce'): NalTransformResult {
      if (!cfg.nalTransformation) throw new ExceedanceLimitError('DISABLED', 'NAL transformation disabled');
      for (const p of premises) bound(p);
      return transformNalEvidence(premises, rule);
    },
  };
}

export interface RunBudget {
  readonly maxSteps: number;
  readonly maxTokens: number;
  readonly usedSteps: number;
  readonly usedTokens: number;
  readonly pressure: number;
}

export interface BudgetDecision {
  readonly at: number;
  readonly runId: string;
  readonly kind: 'budget.allow' | 'budget.warn' | 'budget.deny';
  readonly reason: string;
}

export interface GovernanceMeterOptions {
  readonly maxTokensPerRun?: number;
  readonly maxStepsPerRun?: number;
  readonly now?: () => number;
}

/** Non-fatal per-run budget accounting and audited gate decisions (Stage C). */
export function createGovernanceMeter(options: GovernanceMeterOptions = {}) {
  const cfg = { ...adaptiveDefaults.governance, ...options };
  const usage = new Map<string, { usedSteps: number; usedTokens: number; level: number }>();
  const decisions: BudgetDecision[] = [];

  const budgetOf = (runId: string): RunBudget => {
    const u = usage.get(runId) ?? { usedSteps: 0, usedTokens: 0, level: 0 };
    const pressure = Math.max(u.usedSteps / cfg.maxStepsPerRun, u.usedTokens / cfg.maxTokensPerRun);
    return {
      maxSteps: cfg.maxStepsPerRun,
      maxTokens: cfg.maxTokensPerRun,
      usedSteps: u.usedSteps,
      usedTokens: u.usedTokens,
      pressure: Math.round(Math.min(1, pressure) * 1000) / 1000,
    };
  };

  return {
    record(
      runId: string,
      delta: { tokens?: number; steps?: number }
    ): { budget: RunBudget; decision?: BudgetDecision } {
      const u = usage.get(runId) ?? { usedSteps: 0, usedTokens: 0, level: 0 };
      u.usedSteps += Math.max(0, delta.steps ?? 0);
      u.usedTokens += Math.max(0, delta.tokens ?? 0);
      usage.set(runId, u);
      const budget = budgetOf(runId);
      const level = budget.pressure > 1 || u.usedSteps > cfg.maxStepsPerRun || u.usedTokens > cfg.maxTokensPerRun
        ? 2
        : budget.pressure >= 0.8
          ? 1
          : 0;
      if (level === u.level) return { budget };
      u.level = level;
      const kind = level === 2 ? 'budget.deny' : level === 1 ? 'budget.warn' : 'budget.allow';
      const decision: BudgetDecision = {
        at: options.now?.() ?? Date.now(),
        runId,
        kind,
        reason: `Budget pressure ${budget.pressure} (${u.usedSteps}/${cfg.maxStepsPerRun} steps, ${u.usedTokens}/${cfg.maxTokensPerRun} tokens)`,
      };
      decisions.push(decision);
      if (decisions.length > 64) decisions.shift();
      return { budget, decision };
    },
    snapshot(runId: string): RunBudget {
      return budgetOf(runId);
    },
    decisions(): readonly BudgetDecision[] {
      return [...decisions];
    },
  };
}

export type ExceedanceConfig = Pick<
  AdaptiveConfig,
  'learning' | 'delegation' | 'cognition' | 'governance'
>;

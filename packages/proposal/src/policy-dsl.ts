/**
 * Stage-5 policy DSL evaluation (TODO15 §1.2/S2c step c).
 *
 * A mutation-class row may declare `policyDsl` (an artifact reference). At
 * judge time the boundary resolves the reference to a `DSLProgram`, which is
 * evaluated here over the pure context {trustCeiling, sourceTier, standing}:
 * comparison operators and the risk–verdict default library only — the
 * effectful host calls (`admit`, `demote`, `promote`, `query`, `compose`)
 * are refused before execution, and the program runs on a fresh sandbox
 * where they are not even registered. Evaluation is fuel-metered by the
 * sandbox; any error, a non-`true` result, or an empty program refuses
 * (fail-closed — a policy that cannot be evaluated never silently passes).
 */
import { DSLCompiler, type DSLExpr, type DSLProgram } from '@senars/admit/dsl';
import { createSandbox, defaultSandboxLimits } from '@senars/admit/sandbox';

/** The pure stage-5 context — values only, no ports, no IO. */
export interface PolicyContext {
  readonly trustCeiling?: number;
  readonly sourceTier?: string;
  readonly standing?: number;
}

export type PolicyOutcome = { readonly ok: true } | { readonly ok: false; readonly detail: string };

/** Host calls a policy program may never make (comparison-only context). */
const FORBIDDEN_CALLS: ReadonlySet<string> = new Set([
  'admit',
  'demote',
  'promote',
  'query',
  'compose',
]);

/** First forbidden host call in the expression tree, if any. */
function forbiddenCall(expr: DSLExpr): string | undefined {
  switch (expr.type) {
    case 'admit':
    case 'demote':
    case 'promote':
    case 'query':
    case 'compose':
      return expr.type;
    case 'call':
      return FORBIDDEN_CALLS.has(expr.fn)
        ? expr.fn
        : expr.args.map(forbiddenCall).find((f) => f !== undefined);
    case 'op':
      return expr.args.map(forbiddenCall).find((f) => f !== undefined);
    case 'if':
      return (
        forbiddenCall(expr.cond) ??
        forbiddenCall(expr.then) ??
        (expr.else ? forbiddenCall(expr.else) : undefined)
      );
    case 'let':
      return forbiddenCall(expr.value) ?? forbiddenCall(expr.body);
    case 'fn':
      return forbiddenCall(expr.body);
    case 'list':
      return expr.items.map(forbiddenCall).find((f) => f !== undefined);
    case 'get':
      return forbiddenCall(expr.obj) ?? forbiddenCall(expr.key);
    case 'set':
      return forbiddenCall(expr.obj) ?? forbiddenCall(expr.key) ?? forbiddenCall(expr.value);
    case 'match':
      return (
        forbiddenCall(expr.value) ??
        expr.cases
          .map((c) => forbiddenCall(c.pattern) ?? forbiddenCall(c.body))
          .find((f) => f !== undefined)
      );
    case 'for':
      return forbiddenCall(expr.range) ?? forbiddenCall(expr.body);
    case 'while':
      return forbiddenCall(expr.cond) ?? forbiddenCall(expr.body);
    default:
      return undefined; // const | var | artifact — leaves
  }
}

const compiler = new DSLCompiler();

/** Evaluate a policy program against the pure context. Last expression decides. */
export function evaluatePolicy(program: DSLProgram, context: PolicyContext): PolicyOutcome {
  for (const expr of program.body) {
    const forbidden = forbiddenCall(expr);
    if (forbidden) {
      return { ok: false, detail: `policy program calls forbidden host function '${forbidden}'` };
    }
  }
  if (program.body.length === 0) {
    return { ok: false, detail: 'policy program is empty' };
  }

  const sandbox = createSandbox({
    ...defaultSandboxLimits,
    forbiddenOperators: [
      ...defaultSandboxLimits.forbiddenOperators,
      ...FORBIDDEN_CALLS,
      'internal_admit',
      'internal_demote',
      'internal_promote',
      'internal_query',
      'internal_compose',
    ],
  });
  // Default library: the risk–verdict matrix (C22), as a registered stub the
  // sandbox's `risk-verdict` op backs with the real gate evaluation.
  sandbox.registerFunction({
    name: 'risk-verdict',
    params: ['riskClass', 'status'],
    body: { type: 'literal', value: null },
    fuelCost: 1,
  });
  if (context.trustCeiling !== undefined) sandbox.setVariable('trustCeiling', context.trustCeiling);
  if (context.sourceTier !== undefined) sandbox.setVariable('sourceTier', context.sourceTier);
  if (context.standing !== undefined) sandbox.setVariable('standing', context.standing);

  let value: unknown;
  for (const ast of compiler.compileProgram(program)) {
    const result = sandbox.execute(ast);
    if (!result.success) {
      return { ok: false, detail: `policy evaluation failed: ${result.error}` };
    }
    value = result.value;
  }
  return value === true ? { ok: true } : { ok: false, detail: 'policy predicate did not hold' };
}

/**
 * Declared stage-5 policy programs (TODO16 §1.7/P7) — the first
 * `policyDsl` rows as protected artifacts. Genome mutation-class rows
 * reference these ids; the production boundary resolves them here.
 * Programs are comparison-only over the pure context (see header):
 *
 *   - `policy/standing-floor-v1`: source standing (reputation
 *     multiplier, default-neutral 1) must be at least 0.9 — a source
 *     whose track record has decayed below neutral may not mutate
 *     knobs/heads/rules/projections/patches.
 *   - `policy/trust-floor-v1`: evidence trust ceiling must reach 0.5 —
 *     policy-table mutations require proved evidence, never bare say-so.
 *     (Declared for evidence-gated rows; the successor-plan row binds the
 *     standing floor instead so the in-system dogfood path stays live.)
 */
const gte = (name: string, floor: number): DSLProgram => ({
  id: `policy/${name}-floor-v1`,
  name: `${name}-floor-v1`,
  body: [
    {
      type: 'op',
      op: 'gte',
      args: [
        { type: 'var', name },
        { type: 'const', value: floor },
      ],
    },
  ],
  metadata: {},
});

export const POLICY_PROGRAMS: Readonly<Record<string, DSLProgram>> = {
  'policy/standing-floor-v1': gte('standing', 0.9),
  'policy/trust-floor-v1': gte('trustCeiling', 0.5),
};

/** Production resolver for boundary `resolvePolicy` (unknown ⇒ undefined ⇒ refusal). */
export const resolvePolicyProgram = (ref: string): DSLProgram | undefined => POLICY_PROGRAMS[ref];

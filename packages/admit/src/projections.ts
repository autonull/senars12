/**
 * Projections — the one declarative projection engine (TODO15 §1.4/S2e).
 *
 * Replaces both closure engines (`logics/projections` cross-logic rules and
 * the old verifier engine): every builtin is now a genome `ProjectionSpec`
 * (condition AST + truth params) executed here. Term specs compute truth from
 * the transcribed verifier table and substitute premise terms into the
 * conclusion template; cross-logic specs run digest-pinned handlers whose
 * conditions are still declarative ASTs. Truth is never returned verbatim:
 * `truthMap` then the spec ceiling clamp (`c_out ≤ ceiling · max(c_in)`, K9)
 * apply to every application, and certificate-required specs refuse without
 * a certificate. Each application emits a `ProjectionRecord` for the K9 law.
 */
import { createHash } from 'crypto';
import { PROJECTION_SPECS, ProjectionSpecSchema, type ProjectionSpec } from '@senars/generated';
import { SenarsError } from '@senars/errors/senars-error';
import { unique } from '@senars/util/collections';
import { canonicalJson } from '@senars/kernel/canonical-json';
import { createDerivedStamp, type Stamp } from '@senars/kernel/stamp';
import { Truth, type TruthValue } from '@senars/kernel/truth';
import { termFactory } from '@senars/terms/kernel-terms';
import {
  termInterner,
  TermOp,
  type CompoundTerm,
  type ConstantTerm,
  type Term,
  type VariableTerm,
} from '@senars/terms/kernel-terms/intern';
import {
  and,
  Connective,
  iff,
  implies,
  isAtom,
  isCompound,
  type Atom,
  type Formula,
} from '@senars/logics/axiomatic/ast';
import { VERIFIER_TRUTH_TABLE } from '@senars/rules/verifier-truth-table';
import type { ProjectionRecord } from '@senars/verification/laws/projection-no-laundering';

/** One premise of a projection application. */
export interface ProjectionPremise {
  readonly term: Term;
  readonly truth: TruthValue;
  readonly stamp?: Stamp;
}

/** A cross-logic transform handler (digest-pinned by the engine at load). */
export interface ProjectionHandlerInput {
  readonly term: Term;
  readonly truth: TruthValue;
  readonly stamp?: Stamp;
  readonly formula?: Formula;
}

export interface ProjectionHandlerOutput {
  readonly formula: Formula;
  readonly truth: TruthValue;
  readonly certificate?: string;
}

export type ProjectionHandler = (input: ProjectionHandlerInput) => ProjectionHandlerOutput;

/** One engine application result. */
export interface ProjectionOutput {
  readonly specId: string;
  /** Term-spec conclusion (premise-substituted template). */
  readonly term?: Term;
  /** Cross-logic handler formula. */
  readonly formula?: Formula;
  readonly truth: TruthValue;
  readonly certificate?: string;
  readonly stamp?: Stamp;
  readonly record: ProjectionRecord;
}

/** sha256 over the canonical spec with any pinned digest blanked. */
export function specDigest(spec: ProjectionSpec): string {
  return createHash('sha256')
    .update(canonicalJson({ ...spec, digest: undefined }))
    .digest('hex');
}

/** sha256 over a handler's source — the pin a handler-backed spec is audited by. */
export function handlerDigest(handler: ProjectionHandler): string {
  return createHash('sha256').update(handler.toString()).digest('hex');
}

// ---------------------------------------------------------------------------
// Cross-logic handlers (structural transforms formerly in logics/projections;
// conditions stay declarative in their specs, transforms are pinned here)
// ---------------------------------------------------------------------------

const termToAtom = (term: Term): Atom => {
  if (term.op === TermOp.CONSTANT) {
    return { predicate: (term as ConstantTerm).value, args: [], negated: false };
  }
  if (term.op === TermOp.VARIABLE) {
    return { predicate: (term as VariableTerm).name, args: [], negated: false };
  }
  const ct = term as CompoundTerm;
  return { predicate: ct.op, args: ct.args, negated: false };
};

const atomToTerm = (atom: Atom): Term => {
  if (atom.args.length === 0) return termInterner.constant(atom.predicate);
  if (atom.args.length === 1) return atom.args[0]!;
  return termInterner.compound(TermOp.PRODUCT, ...atom.args);
};

const stampLabel = (stamp?: Stamp): string => stamp?.id ?? 'nostamp';

const axBinary = (input: ProjectionHandlerInput, predicate: string): ProjectionHandlerOutput => {
  const formula = input.formula;
  if (!formula || !isCompound(formula)) {
    throw new SenarsError('Expected compound formula', 'VALIDATION_ERROR', {
      formula: formula?.toString?.() ?? 'unknown',
    });
  }
  const subj = atomToTerm(formula.left as Atom);
  const pred = atomToTerm(formula.right as Atom);
  return {
    formula: { predicate, args: [subj, pred], negated: false } as Formula,
    truth: input.truth,
    certificate: `proj_ax_nal(${stampLabel(input.stamp)})`,
  };
};

export const BUILTIN_PROJECTION_HANDLERS: Readonly<Record<string, ProjectionHandler>> = {
  nal_inheritance_to_implication: (input) => {
    const term = input.term as CompoundTerm;
    return {
      formula: implies(termToAtom(term.args[0]!), termToAtom(term.args[1]!)),
      truth: input.truth,
      certificate: `proj_nal_ax_inh_imp(${stampLabel(input.stamp)})`,
    };
  },
  nal_similarity_to_equivalence: (input) => {
    const term = input.term as CompoundTerm;
    return {
      formula: iff(termToAtom(term.args[0]!), termToAtom(term.args[1]!)),
      truth: input.truth,
      certificate: `proj_nal_ax_sim_iff(${stampLabel(input.stamp)})`,
    };
  },
  nal_conjunction_to_and: (input) => {
    const term = input.term as CompoundTerm;
    const formulas = term.args.map(termToAtom);
    let formula: Formula = formulas[0]!;
    for (let i = 1; i < formulas.length; i++) formula = and(formula, formulas[i]!);
    return {
      formula,
      truth: input.truth,
      certificate: `proj_nal_ax_conj_and(${stampLabel(input.stamp)})`,
    };
  },
  ax_implication_to_inheritance: (input) => axBinary(input, 'inheritance'),
  ax_equivalence_to_similarity: (input) => axBinary(input, 'similarity'),
  nal_truth_to_fuzzy: (input) => ({
    formula: {
      predicate: 'fuzzy_membership',
      args: [
        termInterner.constant(input.truth.f.toFixed(3)),
        termInterner.constant((1 - input.truth.c).toFixed(3)),
      ],
      negated: false,
    } as Formula,
    truth: input.truth,
    certificate: `proj_nal_fuzzy_truth(${stampLabel(input.stamp)})`,
  }),
};

// ---------------------------------------------------------------------------
// Conclusion templates: tiny Narsese-template grammar over premise variables
// ---------------------------------------------------------------------------

const TEMPLATE_TOKEN = /\(|\)|~|==>|<=>|<->|&|\||[A-Za-z]+/g;

const TEMPLATE_OPS: Readonly<Record<string, TermOp>> = {
  '==>': TermOp.IMPLICATION,
  '<=>': TermOp.EQUIVALENCE,
  '<->': TermOp.SIMILARITY,
  '&': TermOp.CONJUNCTION,
  '|': TermOp.DISJUNCTION,
};

type TemplateNode =
  | { readonly type: 'var'; readonly name: string }
  | { readonly type: 'neg'; readonly arg: TemplateNode }
  | { readonly type: 'bin'; readonly op: string; readonly left: TemplateNode; readonly right: TemplateNode };

/** Parse a premise/conclusion template (`(~B ==> ~A)`, `(A ==> B)`, `B`, …). */
function parseTemplate(template: string): TemplateNode {
  const tokens = template.match(TEMPLATE_TOKEN) ?? [];
  let pos = 0;
  const peek = (): string | undefined => tokens[pos];
  const parseUnary = (): TemplateNode => {
    const token = tokens[pos++]!;
    if (token === '~') return { type: 'neg', arg: parseUnary() };
    if (token === '(') {
      const inner = parseExpr();
      if (tokens[pos++] !== ')') {
        throw new SenarsError(`Unbalanced template '${template}'`, 'PARSE_ERROR', { template });
      }
      return inner;
    }
    return { type: 'var', name: token };
  };
  const parseExpr = (): TemplateNode => {
    let left = parseUnary();
    for (;;) {
      const op = peek();
      if (op !== undefined && op in TEMPLATE_OPS) {
        pos++;
        left = { type: 'bin', op, left, right: parseUnary() };
      } else {
        return left;
      }
    }
  };
  const node = parseExpr();
  if (pos !== tokens.length) {
    throw new SenarsError(`Trailing tokens in template '${template}'`, 'PARSE_ERROR', { template });
  }
  return node;
}

function templateVars(node: TemplateNode, into = new Set<string>()): Set<string> {
  switch (node.type) {
    case 'var':
      into.add(node.name);
      break;
    case 'neg':
      templateVars(node.arg, into);
      break;
    case 'bin':
      templateVars(node.left, into);
      templateVars(node.right, into);
      break;
  }
  return into;
}

/** Match a premise template against a term, binding variables (pattern unification). */
function matchTemplate(node: TemplateNode, term: Term, bindings: Map<string, Term>): boolean {
  switch (node.type) {
    case 'var': {
      const prev = bindings.get(node.name);
      if (prev) return prev.toString() === term.toString();
      bindings.set(node.name, term);
      return true;
    }
    case 'neg':
      return (
        term.op === TermOp.NEGATION &&
        matchTemplate(node.arg, (term as CompoundTerm).args[0]!, bindings)
      );
    case 'bin': {
      if (term.op !== TEMPLATE_OPS[node.op]) return false;
      const args = (term as CompoundTerm).args;
      return (
        args.length === 2 &&
        matchTemplate(node.left, args[0]!, bindings) &&
        matchTemplate(node.right, args[1]!, bindings)
      );
    }
  }
}

/** Instantiate a conclusion template from pattern bindings. */
function instantiateTemplate(node: TemplateNode, bindings: ReadonlyMap<string, Term>): Term {
  switch (node.type) {
    case 'var': {
      const bound = bindings.get(node.name);
      if (!bound) {
        throw new SenarsError(`Unbound template variable '${node.name}'`, 'VALIDATION_ERROR', {
          variable: node.name,
        });
      }
      return bound;
    }
    case 'neg':
      return termFactory.negation(instantiateTemplate(node.arg, bindings));
    case 'bin': {
      const left = instantiateTemplate(node.left, bindings);
      const right = instantiateTemplate(node.right, bindings);
      return node.op === '==>'
        ? termFactory.implication(left, right)
        : node.op === '<=>'
          ? termFactory.equivalence(left, right)
          : node.op === '<->'
            ? termFactory.similarity(left, right)
            : node.op === '&'
              ? termFactory.conjunction(left, right)
              : termFactory.disjunction(left, right);
    }
  }
}

// ---------------------------------------------------------------------------
// The engine
// ---------------------------------------------------------------------------

export class ProjectionEngine {
  private readonly specs = new Map<string, ProjectionSpec>();
  private readonly digests = new Map<string, string>();
  private readonly invalid = new Map<string, string>();
  private readonly templates = new Map<string, { premise: TemplateNode; conclusion: TemplateNode }>();

  constructor(
    specs: Readonly<Record<string, ProjectionSpec>> = PROJECTION_SPECS,
    private readonly handlers: Readonly<Record<string, ProjectionHandler>> =
      BUILTIN_PROJECTION_HANDLERS
  ) {
    for (const [id, raw] of Object.entries(specs)) {
      try {
        const spec = ProjectionSpecSchema.parse(raw);
        const digest = specDigest(spec);
        if (spec.digest !== undefined && spec.digest !== digest) {
          throw new Error(`pinned digest ${spec.digest} != computed ${digest}`);
        }
        if (spec.handler !== undefined && !handlers[spec.handler]) {
          throw new Error(`handler '${spec.handler}' not registered`);
        }
        if (spec.truthParams.fnName !== undefined) this.assertFnResolvable(spec);
        if (spec.truthParams.fnName !== undefined) {
          if (!spec.premiseTemplate || !spec.conclusionTemplate) {
            throw new Error('fnName spec requires premiseTemplate and conclusionTemplate');
          }
          const premise = parseTemplate(spec.premiseTemplate);
          const conclusion = parseTemplate(spec.conclusionTemplate);
          const unbound = [...templateVars(conclusion)].filter((v) => !templateVars(premise).has(v));
          if (unbound.length > 0) {
            throw new Error(`conclusion variables unbound by premise: ${unbound.join(', ')}`);
          }
          this.templates.set(id, { premise, conclusion });
        }
        this.specs.set(id, spec);
        this.digests.set(id, digest);
      } catch (error) {
        this.invalid.set(id, error instanceof Error ? error.message : String(error));
      }
    }
  }

  private assertFnResolvable(spec: ProjectionSpec): void {
    const table =
      spec.conditionAST.kind === 'arity' && spec.conditionAST.count === 2
        ? VERIFIER_TRUTH_TABLE.BINARY_TRUTH
        : VERIFIER_TRUTH_TABLE.UNARY_TRUTH;
    if (!table[spec.truthParams.fnName!]) {
      throw new Error(`truth function '${spec.truthParams.fnName}' not in verifier table`);
    }
  }

  /** Spec validation report (the absorbed `verifyAll` capability). */
  verifySpecs(): { verified: string[]; failed: { id: string; reason: string }[] } {
    return {
      verified: [...this.specs.keys()],
      failed: [...this.invalid].map(([id, reason]) => ({ id, reason })),
    };
  }

  /** The computed digest pinning one loaded spec. */
  digestOf(specId: string): string | undefined {
    return this.digests.get(specId);
  }

  /** All loaded specs by id (invalid ones excluded — see `verifySpecs`). */
  getSpecs(): ReadonlyMap<string, ProjectionSpec> {
    return this.specs;
  }

  private conditionHolds(
    spec: ProjectionSpec,
    premises: readonly ProjectionPremise[],
    formula?: Formula
  ): boolean {
    const condition = spec.conditionAST;
    switch (condition.kind) {
      case 'always':
        return premises.length > 0;
      case 'term-op':
        return premises[0] !== undefined && premises[0].term.op === TermOp[condition.op as keyof typeof TermOp];
      case 'arity':
        return premises.length === condition.count;
      case 'formula':
        return (
          formula !== undefined &&
          isCompound(formula) &&
          formula.connective === Connective[condition.connective as keyof typeof Connective] &&
          (!condition.atoms ||
            (formula.left !== undefined &&
              formula.right !== undefined &&
              isAtom(formula.left) &&
              isAtom(formula.right)))
        );
    }
  }

  /** Specs whose condition holds for these premises (term specs; id-sorted). */
  findApplicable(premises: readonly ProjectionPremise[]): { id: string; spec: ProjectionSpec }[] {
    return [...this.specs.entries()]
      .filter(([, spec]) => spec.truthParams.fnName !== undefined)
      .filter(([, spec]) => this.conditionHolds(spec, premises))
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([id, spec]) => ({ id, spec }));
  }

  /** Apply truthMap then the ceiling clamp: `c_out ≤ ceiling · max(c_in)` (K9). */
  private applyTruthParams(spec: ProjectionSpec, truth: TruthValue, premises: readonly ProjectionPremise[]): TruthValue {
    const maxC = premises.reduce((m, p) => Math.max(m, p.truth.c), 0);
    const mapped = spec.truthParams.truthMap
      ? Truth.create(truth.f, truth.c * spec.truthParams.truthMap.scale + spec.truthParams.truthMap.shift)
      : truth;
    return Truth.create(mapped.f, Math.min(mapped.c, spec.truthParams.ceiling * maxC));
  }

  /**
   * Apply one spec. Returns `null` when the spec is unknown or its condition
   * does not hold (typed refusal, no output minted); throws when the spec is
   * invalid or a certificate-required output carries no certificate.
   */
  apply(
    specId: string,
    premises: readonly ProjectionPremise[],
    context?: { readonly formula?: Formula }
  ): ProjectionOutput | null {
    const invalidReason = this.invalid.get(specId);
    if (invalidReason) {
      throw new SenarsError(`Projection spec '${specId}' invalid: ${invalidReason}`, 'VALIDATION_ERROR', {
        specId,
      });
    }
    const spec = this.specs.get(specId);
    if (!spec || !this.conditionHolds(spec, premises, context?.formula)) return null;

    let term: Term | undefined;
    let formula: Formula | undefined;
    let certificate: string | undefined;
    let rawTruth: TruthValue;

    if (spec.truthParams.fnName !== undefined) {
      const fnName = spec.truthParams.fnName;
      const [f, c] =
        premises.length === 2
          ? VERIFIER_TRUTH_TABLE.BINARY_TRUTH[fnName]!(
              premises[0]!.truth.f,
              premises[1]!.truth.f,
              premises[0]!.truth.c,
              premises[1]!.truth.c
            )
          : VERIFIER_TRUTH_TABLE.UNARY_TRUTH[fnName]!(premises[0]!.truth.f, premises[0]!.truth.c);
      rawTruth = { f, c };
      const compiled = this.templates.get(specId)!;
      const bindings = new Map<string, Term>();
      if (!matchTemplate(compiled.premise, premises[0]!.term, bindings)) return null;
      term = instantiateTemplate(compiled.conclusion, bindings);
    } else {
      const handler = this.handlers[spec.handler!]!;
      const output = handler({
        term: premises[0]!.term,
        truth: premises[0]!.truth,
        stamp: premises[0]!.stamp,
        formula: context?.formula,
      });
      formula = output.formula;
      certificate = output.certificate;
      rawTruth = output.truth;
      if (spec.certificateRequired && !certificate) {
        throw new SenarsError(
          `Projection spec '${specId}' requires a certificate but its handler produced none`,
          'VALIDATION_ERROR',
          { specId }
        );
      }
    }

    const truth = this.applyTruthParams(spec, rawTruth, premises);
    const premiseStamps = premises.flatMap((p) => (p.stamp ? [p.stamp] : []));
    const stamp =
      premiseStamps.length > 0
        ? createDerivedStamp(premiseStamps, `proj:${specId}`, {
            evidenceRefs: [{ kind: `projection-derived:${specId}`, originId: this.digests.get(specId)! }],
          })
        : undefined;
    const inputKinds = unique(premiseStamps.flatMap((s) => s.evidenceRefs.map((r) => r.kind)));
    const outputKinds = stamp
      ? unique(stamp.evidenceRefs.map((r) => r.kind))
      : [...inputKinds, `projection-derived:${specId}`];

    return {
      specId,
      term,
      formula,
      truth,
      certificate,
      stamp,
      record: {
        specId,
        ceiling: spec.truthParams.ceiling,
        premises: premises.map((p) => ({ truth: p.truth })),
        outputTruth: truth,
        inputKinds,
        outputKinds,
        claimStampId: stamp?.id ?? specId,
        supportingStampIds: premiseStamps.map((s) => s.id),
        // Nothing descends from a just-minted output stamp at apply time.
        descendantStampIds: [],
      },
    };
  }

  /**
   * Cross-logic projection by direction: first spec (ceiling-descending)
   * whose from/to match and whose condition holds, or `null` (typed refusal —
   * e.g. FUZZY_TO_NAL has no spec, so it refuses rather than guessing).
   */
  projectCrossLogic(
    source: ProjectionPremise & { readonly formula?: Formula },
    from: string,
    to: string
  ): ProjectionOutput | null {
    const candidates = [...this.specs.entries()]
      .filter(([, s]) => s.from === from && s.to === to && s.handler !== undefined)
      .sort(([, a], [, b]) => b.truthParams.ceiling - a.truthParams.ceiling);
    for (const [id] of candidates) {
      const output = this.apply(id, [source], { formula: source.formula });
      if (output) return output;
    }
    return null;
  }
}

/** Create the unified engine over the genome specs + builtin handlers. */
export function createProjectionEngine(
  specs?: Readonly<Record<string, ProjectionSpec>>,
  handlers?: Readonly<Record<string, ProjectionHandler>>
): ProjectionEngine {
  return new ProjectionEngine(specs, handlers);
}

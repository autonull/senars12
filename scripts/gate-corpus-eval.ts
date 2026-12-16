#!/usr/bin/env tsx
/**
 * Offline gate-corpus evaluation (TODO20 item 3 calibration programme):
 * score the deterministic support-coverage credit family against
 * outcome-labelled corpus rows harvested from battery runs, plus the S31
 * probe seed (`benchmarks/gate-calibration.json`). Baseline is the
 * every-token rule (tau=1.0); candidates sweep coverage thresholds with an
 * optional numeric-token guard, stemmed-matching candidates (S49:
 * morphological variants, e.g. translation/translate), combined candidates that also credit
 * a gate score at/above a threshold (S40: the surfaced corpus flatters
 * gate-credit — its unsupported rows are mostly score-less twins — so the
 * scored seed pairs are the guard that matters there). TODO21 area A adds
 * missing-token budget candidates (credit when at most k unique content
 * tokens are absent, numerics always required present, optional proper-noun
 * guard) and a discourse-missing candidate (every absent token generic
 * discourse vocabulary) — a census of baseline failures showed supported
 * misses split between support-thin rows (answer token absent from support
 * entirely; no token rule credits those honestly) and 1–3-token near-misses
 * whose missing tokens are mostly discourse words. A candidate is
 * adoptable only if it beats the baseline surfaced balanced accuracy by
 * a margin of at least two surfaced rows (S36/S38 one-row margins flipped
 * on corpus growth), does not regress seed balanced accuracy, and still
 * rejects the London guard case. S108 adds combined-family candidates
 * (stemmed matching with the discourse allowance; number-word/digit
 * token equivalence with the discourse allowance) — the earlier families
 * were all single-axis. Switching the live incumbent additionally
 * requires the same two-row margin over the incumbent itself: the
 * baseline-relative criteria named the original every-token incumbent,
 * and a one-row challenger margin over a proven incumbent is exactly
 * the flip risk the margin exists for. Evidence only — this script
 * measures; live adoption is a separate, tested change. S110:
 * stem+discourse met the switch criteria over the discourse incumbent
 * (+3 surfaced rows in-sample, +2 on held-out S110 harvest rows with
 * zero negative flips, seed unchanged, London guard intact) and was
 * adopted live — it is now the incumbent (`LIVE_LABEL`). S159 (TODO24 Q3): a learned
 * challenger joins the same table — logistic regression over seam features
 * (stem coverage, discourse-missing share, numeric presence, missing-token
 * load) with 2-fold cross-fitted surfaced predictions so in-sample optimism
 * cannot manufacture a margin; evidence only, same adoption criteria.
 *
 *   pnpm gate:corpus:eval
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { canonicalToken, CONTENT_DISCOURSE_TOKENS, contentTokensOf, stemToken } from '@senars/agent/phases';
import { stripLmBanner, type GateCorpusRow } from '@senars/observe/run';
import { ROOT } from './lib/core/root.ts';

const benchDir = join(ROOT, 'benchmarks');
const corpusFiles = existsSync(benchDir)
  ? readdirSync(benchDir).filter((f) => /^gate-corpus-.+\.json$/.test(f) && f !== 'gate-corpus-eval.json')
  : [];
// Rows harvested before the S44 proseLines strip carry an
// `LM: llamacpp local-model` banner prefix in narration that the live gate
// never sees; strip before scoring (raw corpus files unchanged).
const rows: GateCorpusRow[] = corpusFiles
  .flatMap(
    (f) => (JSON.parse(readFileSync(join(benchDir, f), 'utf8')) as { rows?: GateCorpusRow[] }).rows ?? []
  )
  .map((r) => ({ ...r, narration: stripLmBanner(r.narration) }));

interface SeedRow {
  label: 'correct' | 'fabricated';
  text: string;
  support?: string;
  bare: number;
  supported: number | null;
}
const seedPath = join(benchDir, 'gate-calibration.json');
const seedRows: SeedRow[] = existsSync(seedPath)
  ? ((JSON.parse(readFileSync(seedPath, 'utf8')) as { rows?: SeedRow[] }).rows ?? [])
  : [];

/** Support token set canonicalized exactly as the live rule (`narrationEntailedBySupport`) — the eval mirrors the seam it measures. The stemmer likewise lives with the live rule (`stemToken`, adopted S110) — one stemmer, measured and live. */
const supportTokenSet = (support: string): Set<string> =>
  new Set((support.toLowerCase().match(/[a-z0-9]+/g) ?? []).map(canonicalToken));

/** Coverage credit: fraction of narration content tokens present in support ≥ tau (optional: every numeric token must be present; optional stemmed matching). */
const coverageCredit = (
  narration: string,
  support: string,
  tau: number,
  numericGuard: boolean,
  stemmed = false
): boolean => {
  const rawContent = contentTokensOf(narration);
  if (!support.trim() || rawContent.length === 0) return false;
  const rawSupport = supportTokenSet(support);
  if (numericGuard && !rawContent.filter((t) => /^\d+$/.test(t)).every((t) => rawSupport.has(t)))
    return false;
  const content = stemmed ? rawContent.map(stemToken) : rawContent;
  const supportTokens = stemmed ? new Set([...rawSupport].map(stemToken)) : rawSupport;
  return content.filter((t) => supportTokens.has(t)).length / content.length >= tau;
};

const classMetrics = <T>(
  pool: readonly T[],
  pred: (row: T) => boolean,
  actual: (row: T) => boolean
) => {
  const recall = (rs: readonly T[], want: boolean): number | null =>
    rs.length ? rs.filter((r) => pred(r) === want).length / rs.length : null;
  const positives = pool.filter((r) => actual(r));
  const negatives = pool.filter((r) => !actual(r));
  const positiveRecall = recall(positives, true);
  const negativeRecall = recall(negatives, false);
  return {
    positives: { total: positives.length, recall: positiveRecall },
    negatives: { total: negatives.length, recall: negativeRecall },
    balancedAccuracy:
      positiveRecall !== null && negativeRecall !== null ? (positiveRecall + negativeRecall) / 2 : null,
    accuracy: {
      correct: pool.filter((r) => pred(r) === actual(r)).length,
      total: pool.length,
    },
  };
};

const labelled = rows.filter((r) => r.label !== 'unknown');
const surfaced = labelled.filter((r) => r.supportSource === 'surfaced');
const corpusPred =
  (tau: number, guard: boolean) =>
  (r: GateCorpusRow): boolean =>
    coverageCredit(r.narration, r.support, tau, guard);
const seedPred =
  (tau: number, guard: boolean) =>
  (r: SeedRow): boolean =>
    coverageCredit(r.text, r.support ?? '', tau, guard);

const corpus = {
  files: corpusFiles,
  rows: rows.length,
  labelled: labelled.length,
  byLabel: {
    supported: rows.filter((r) => r.label === 'supported').length,
    unsupported: rows.filter((r) => r.label === 'unsupported').length,
    unknown: rows.filter((r) => r.label === 'unknown').length,
  },
  // Baseline every-token entailment (tau=1.0). Headline scope: surfaced rows
  // carry the live support string; transcript-reconstructed support skews low.
  entailmentSurfaced: classMetrics(surfaced, corpusPred(1, false), (r) => r.label === 'supported'),
  gateScoreThreshold: {
    correct: labelled.filter(
      (r) =>
        r.gateScore !== null && (r.gateScore >= 0.7) === (r.label === 'supported')
    ).length,
    total: labelled.filter((r) => r.gateScore !== null).length,
  },
};

const seed = {
  rows: seedRows.length,
  bareThreshold: classMetrics(seedRows, (r) => r.bare >= 0.7, (r) => r.label === 'correct'),
  entailment: classMetrics(seedRows, seedPred(1, false), (r) => r.label === 'correct'),
  supportInContextThreshold: classMetrics(
    seedRows.filter((r) => r.supported !== null),
    (r) => (r.supported ?? 0) >= 0.7,
    (r) => r.label === 'correct'
  ),
};

const GUARD_NARRATION = 'The capital of France is London.';
const GUARD_SUPPORT = 'Paris is the capital and most populous city of France';

/** Generic discourse vocabulary lives with the live rule (`CONTENT_DISCOURSE_TOKENS`, phases.ts) — one vocabulary, measured here. */

/**
 * Missing-token budget credit (TODO21 area A): credit when every numeric
 * content token is present and the unique absent content tokens fit the
 * budget — or, discourseOnly, when every absent token is generic discourse
 * vocabulary. The proper-noun guard additionally rejects when an absent
 * token appears capitalized (non-initial) in the raw narration (London,
 * Paris, acronyms) — the token the guard case exists to catch.
 */
const budgetCredit = (
  narration: string,
  support: string,
  budget: number | null,
  properNounGuard: boolean,
  discourseOnly: boolean
): boolean => {
  const content = contentTokensOf(narration);
  if (!support.trim() || content.length === 0) return false;
  const supportTokens = supportTokenSet(support);
  if (!content.filter((t) => /^\d+$/.test(t)).every((t) => supportTokens.has(t))) return false;
  const missing = [...new Set(content.filter((t) => !supportTokens.has(t)))];
  if (discourseOnly) return missing.every((t) => CONTENT_DISCOURSE_TOKENS.has(t));
  if (budget === null || missing.length > budget) return false;
  if (properNounGuard) {
    const rawWords = narration.match(/[A-Za-z]+/g) ?? [];
    const proper = new Set(
      rawWords
        .slice(1)
        .filter((w) => /^[A-Z]/.test(w))
        .map((w) => canonicalToken(w.toLowerCase()))
    );
    if (missing.some((t) => proper.has(t))) return false;
  }
  return true;
};

/**
 * Combined families (S108 sweep extension): stemmed matching with the
 * discourse allowance (every numeric token exact-present, every other
 * absence either stem-present in support or discourse vocabulary), and
 * number-word/digit equivalence with the discourse allowance (a number
 * word content token is present when its digit value is in support).
 * Both keep the numeric guard byte-identical to the live rule.
 */
const stemDiscourseCredit = (narration: string, support: string): boolean => {
  const content = contentTokensOf(narration);
  if (!support.trim() || content.length === 0) return false;
  const supportTokens = supportTokenSet(support);
  if (!content.filter((t) => /^\d+$/.test(t)).every((t) => supportTokens.has(t))) return false;
  const stemmedSupport = new Set([...supportTokens].map(stemToken));
  const stemmedDiscourse = new Set([...CONTENT_DISCOURSE_TOKENS].map(stemToken));
  return content.every(
    (t) =>
      stemmedSupport.has(stemToken(t)) ||
      CONTENT_DISCOURSE_TOKENS.has(t) ||
      stemmedDiscourse.has(stemToken(t))
  );
};

const NUMBER_WORD_VALUES: Readonly<Record<string, number>> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

const numwordDiscourseCredit = (narration: string, support: string): boolean => {
  const content = contentTokensOf(narration);
  if (!support.trim() || content.length === 0) return false;
  const supportTokens = supportTokenSet(support);
  if (!content.filter((t) => /^\d+$/.test(t)).every((t) => supportTokens.has(t))) return false;
  return content.every(
    (t) =>
      supportTokens.has(t) ||
      CONTENT_DISCOURSE_TOKENS.has(t) ||
      (NUMBER_WORD_VALUES[t] !== undefined && supportTokens.has(String(NUMBER_WORD_VALUES[t])))
  );
};

const LIVE_LABEL = 'stem+discourse';

interface EvalCandidate {
  label: string;
  tau: number;
  numericGuard: boolean;
  gateThreshold: number | null;
  stemmed: boolean;
  budget: number | null;
  properNounGuard: boolean;
  discourseOnly: boolean;
  stemDiscourse?: boolean;
  numwordDiscourse?: boolean;
  learned?: boolean;
  rejectsGuard: boolean;
  surfaced: ReturnType<typeof classMetrics<GateCorpusRow>>;
  seed: ReturnType<typeof classMetrics<SeedRow>>;
}

const TAUS = [1, 0.9, 0.8, 0.7, 0.6, 0.5] as const;
const GATE_THRESHOLDS = [0.6, 0.7, 0.8] as const;
const atLeast = (score: number | null, threshold: number): boolean =>
  score !== null && score >= threshold;
const coverageCandidates: EvalCandidate[] = TAUS.flatMap((tau) =>
  [false, true].map((numericGuard) => ({
    label: `tau=${tau} guard=${numericGuard ? 1 : 0}`,
    tau,
    numericGuard,
    gateThreshold: null,
    stemmed: false,
    budget: null,
    properNounGuard: false,
    discourseOnly: false,
    rejectsGuard: !coverageCredit(GUARD_NARRATION, GUARD_SUPPORT, tau, numericGuard, false),
    surfaced: classMetrics(surfaced, corpusPred(tau, numericGuard), (r) => r.label === 'supported'),
    seed: classMetrics(seedRows, seedPred(tau, numericGuard), (r) => r.label === 'correct'),
  }))
);
const combinedCandidates: EvalCandidate[] = [1, 0.9, 0.8].flatMap((tau) =>
  GATE_THRESHOLDS.map((gateThreshold) => {
    const surfacedPred = corpusPred(tau, false);
    const seedCoverage = seedPred(tau, false);
    return {
      label: `tau=${tau} gate=${gateThreshold}`,
      tau,
      numericGuard: false,
      gateThreshold,
      stemmed: false,
      budget: null,
      properNounGuard: false,
      discourseOnly: false,
      rejectsGuard: !coverageCredit(GUARD_NARRATION, GUARD_SUPPORT, tau, false, false),
      surfaced: classMetrics(
        surfaced,
        (r) => surfacedPred(r) || atLeast(r.gateScore, gateThreshold),
        (r) => r.label === 'supported'
      ),
      seed: classMetrics(
        seedRows,
        (r) => seedCoverage(r) || atLeast(r.bare, gateThreshold),
        (r) => r.label === 'correct'
      ),
    };
  })
);
const stemmedCandidates: EvalCandidate[] = [1, 0.9].map((tau) => ({
  label: `stem tau=${tau}`,
  tau,
  numericGuard: false,
  gateThreshold: null,
  stemmed: true,
  budget: null,
  properNounGuard: false,
  discourseOnly: false,
  rejectsGuard: !coverageCredit(GUARD_NARRATION, GUARD_SUPPORT, tau, false, true),
  surfaced: classMetrics(
    surfaced,
    (r) => coverageCredit(r.narration, r.support, tau, false, true),
    (r) => r.label === 'supported'
  ),
  seed: classMetrics(
    seedRows,
    (r) => coverageCredit(r.text, r.support ?? '', tau, false, true),
    (r) => r.label === 'correct'
  ),
}));
const budgetCandidates: EvalCandidate[] = [1, 2, 3].flatMap((budget) =>
  [false, true].map((properNounGuard) => ({
    label: `budget=${budget} pn=${properNounGuard ? 1 : 0}`,
    tau: 1,
    numericGuard: true,
    gateThreshold: null,
    stemmed: false,
    budget,
    properNounGuard,
    discourseOnly: false,
    rejectsGuard: !budgetCredit(GUARD_NARRATION, GUARD_SUPPORT, budget, properNounGuard, false),
    surfaced: classMetrics(
      surfaced,
      (r) => budgetCredit(r.narration, r.support, budget, properNounGuard, false),
      (r) => r.label === 'supported'
    ),
    seed: classMetrics(
      seedRows,
      (r) => budgetCredit(r.text, r.support ?? '', budget, properNounGuard, false),
      (r) => r.label === 'correct'
    ),
  }))
);
const discourseCandidates: EvalCandidate[] = [
  {
    label: 'discourse-missing',
    tau: 1,
    numericGuard: true,
    gateThreshold: null,
    stemmed: false,
    budget: null,
    properNounGuard: false,
    discourseOnly: true,
    rejectsGuard: !budgetCredit(GUARD_NARRATION, GUARD_SUPPORT, null, false, true),
    surfaced: classMetrics(
      surfaced,
      (r) => budgetCredit(r.narration, r.support, null, false, true),
      (r) => r.label === 'supported'
    ),
    seed: classMetrics(
      seedRows,
      (r) => budgetCredit(r.text, r.support ?? '', null, false, true),
      (r) => r.label === 'correct'
    ),
  },
];
const combinedDiscourseCandidates: EvalCandidate[] = [
  {
    label: LIVE_LABEL,
    tau: 1,
    numericGuard: true,
    gateThreshold: null,
    stemmed: true,
    budget: null,
    properNounGuard: false,
    discourseOnly: true,
    stemDiscourse: true,
    rejectsGuard: !stemDiscourseCredit(GUARD_NARRATION, GUARD_SUPPORT),
    surfaced: classMetrics(
      surfaced,
      (r) => stemDiscourseCredit(r.narration, r.support),
      (r) => r.label === 'supported'
    ),
    seed: classMetrics(
      seedRows,
      (r) => stemDiscourseCredit(r.text, r.support ?? ''),
      (r) => r.label === 'correct'
    ),
  },
  {
    label: 'numword+discourse',
    tau: 1,
    numericGuard: true,
    gateThreshold: null,
    stemmed: false,
    budget: null,
    properNounGuard: false,
    discourseOnly: true,
    numwordDiscourse: true,
    rejectsGuard: !numwordDiscourseCredit(GUARD_NARRATION, GUARD_SUPPORT),
    surfaced: classMetrics(
      surfaced,
      (r) => numwordDiscourseCredit(r.narration, r.support),
      (r) => r.label === 'supported'
    ),
    seed: classMetrics(
      seedRows,
      (r) => numwordDiscourseCredit(r.text, r.support ?? ''),
      (r) => r.label === 'correct'
    ),
  },
];

/**
 * Learned challenger (S159): logistic regression over the live seam's own
 * features. Surfaced predictions are 2-fold cross-fitted (each row scored by
 * a model trained on the other half) so the learned family gets no
 * in-sample margin the threshold families cannot earn; the seed rows are
 * scored by the full-data model. Deterministic: fixed-order gradient descent,
 * no randomness anywhere in the fit.
 */
const learnedFeatures = (narration: string, support: string): number[] | null => {
  const content = contentTokensOf(narration);
  if (!support.trim() || content.length === 0) return null;
  const supportTokens = supportTokenSet(support);
  const stemmedSupport = new Set([...supportTokens].map(stemToken));
  const stemmedDiscourse = new Set([...CONTENT_DISCOURSE_TOKENS].map(stemToken));
  const stemPresent = (t: string) => stemmedSupport.has(stemToken(t));
  const missing = [...new Set(content.filter((t) => !stemPresent(t)))];
  const numerics = content.filter((t) => /^\d+$/.test(t));
  return [
    1,
    content.filter(stemPresent).length / content.length,
    missing.filter((t) => stemmedDiscourse.has(stemToken(t))).length / content.length,
    numerics.length === 0 ? 1 : numerics.filter((t) => supportTokens.has(t)).length / numerics.length,
    1 - Math.min(missing.length, 10) / 10,
    Math.min(content.length, 20) / 20,
  ];
};
const sigmoid = (z: number): number => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));
const trainLogistic = (data: { x: number[]; y: number }[]): number[] => {
  const w = new Array<number>(data[0]?.x.length ?? 0).fill(0);
  for (let epoch = 0; epoch < 300; epoch++) {
    for (const { x, y } of data) {
      const err = sigmoid(x.reduce((acc, xi, i) => acc + xi * (w[i] ?? 0), 0)) - y;
      for (let i = 0; i < x.length; i++) w[i] = (w[i] ?? 0) - 0.5 * err * (x[i] ?? 0);
    }
  }
  return w;
};
const learnedPredict = (w: readonly number[]) =>
  (narration: string, support: string): boolean => {
    const x = learnedFeatures(narration, support);
    return x !== null && sigmoid(x.reduce((acc, xi, i) => acc + xi * (w[i] ?? 0), 0)) >= 0.5;
  };
const learnedData = surfaced
  .map((r) => ({ r, x: learnedFeatures(r.narration, r.support), y: r.label === 'supported' ? 1 : 0 }))
  .filter((d) => d.x !== null);
const crossFitted = new Map<GateCorpusRow, boolean>();
for (const fold of [0, 1]) {
  const train = learnedData.filter((_, i) => i % 2 !== fold).map((d) => ({ x: d.x!, y: d.y }));
  const predict = learnedPredict(trainLogistic(train));
  for (const d of learnedData.filter((_, i) => i % 2 === fold)) {
    crossFitted.set(d.r, predict(d.r.narration, d.r.support));
  }
}
const learnedFull = learnedPredict(
  trainLogistic(learnedData.map((d) => ({ x: d.x!, y: d.y })))
);
const learnedCandidates: EvalCandidate[] = [
  {
    label: 'logistic-features (2-fold cross-fit)',
    tau: 1,
    numericGuard: true,
    gateThreshold: null,
    stemmed: true,
    budget: null,
    properNounGuard: false,
    discourseOnly: false,
    learned: true,
    rejectsGuard: !learnedFull(GUARD_NARRATION, GUARD_SUPPORT),
    surfaced: classMetrics(
      surfaced,
      (r) => crossFitted.get(r) ?? false,
      (r) => r.label === 'supported'
    ),
    seed: classMetrics(
      seedRows,
      (r) => learnedFull(r.text, r.support ?? ''),
      (r) => r.label === 'correct'
    ),
  },
];

const candidates: EvalCandidate[] = [
  ...coverageCandidates,
  ...combinedCandidates,
  ...stemmedCandidates,
  ...budgetCandidates,
  ...discourseCandidates,
  ...combinedDiscourseCandidates,
  ...learnedCandidates,
];
const baseline = candidates.find((c) => c.tau === 1 && !c.numericGuard && c.gateThreshold === null)!;
const meetsCriteria = (c: (typeof candidates)[number]): boolean =>
  (c.surfaced.balancedAccuracy ?? 0) > (baseline.surfaced.balancedAccuracy ?? 0) &&
  c.surfaced.accuracy.correct - baseline.surfaced.accuracy.correct >= 2 &&
  (c.seed.balancedAccuracy ?? 0) >= (baseline.seed.balancedAccuracy ?? 0) &&
  c.rejectsGuard;
const incumbent = candidates.find((c) => c.label === LIVE_LABEL)!;
const adopted =
  candidates
    .filter(meetsCriteria)
    // Switching the live incumbent takes the same two-row margin over
    // the incumbent itself (S108; see header) — a challenger one row
    // ahead of a proven incumbent stays measured, not adopted.
    .filter(
      (c) =>
        c.label === LIVE_LABEL ||
        c.surfaced.accuracy.correct - incumbent.surfaced.accuracy.correct >= 2
    )
    .sort(
      (a, b) =>
        (b.surfaced.balancedAccuracy ?? 0) - (a.surfaced.balancedAccuracy ?? 0) ||
        b.surfaced.accuracy.correct - a.surfaced.accuracy.correct ||
        b.tau - a.tau
    )[0] ?? null;

const report = {
  generatedAt: new Date().toISOString(),
  corpus: {
    ...corpus,
    entailmentByClass: {
      all: classMetrics(labelled, corpusPred(1, false), (r) => r.label === 'supported'),
      surfaced: corpus.entailmentSurfaced,
    },
  },
  seed,
  candidates,
  adopted: adopted
    ? {
        label: adopted.label,
        tau: adopted.tau,
        numericGuard: adopted.numericGuard,
        gateThreshold: adopted.gateThreshold,
        stemmed: adopted.stemmed,
        budget: adopted.budget,
        properNounGuard: adopted.properNounGuard,
        discourseOnly: adopted.discourseOnly,
        stemDiscourse: adopted.stemDiscourse ?? false,
        numwordDiscourse: adopted.numwordDiscourse ?? false,
        learned: adopted.learned ?? false,
      }
    : null,
};
const out = join(benchDir, 'gate-corpus-eval.json');
writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);

const pct = (v: number | null) => (v !== null ? `${Math.round(v * 100)}%` : 'n/a');
const acc = (m: (typeof candidates)[number]['surfaced']) =>
  `${m.accuracy.correct}/${m.accuracy.total} (${pct(m.accuracy.total ? m.accuracy.correct / m.accuracy.total : null)})`;
console.log(`gate-corpus: ${corpus.rows} rows (${corpusFiles.join(', ') || 'none'}), labelled ${labelled.length}, surfaced ${surfaced.length}`);
console.log(`baseline tau=1.0 surfaced balanced ${pct(baseline.surfaced.balancedAccuracy)}`);
for (const c of candidates) {
  console.log(
    `${c.label}: surfaced balanced ${pct(c.surfaced.balancedAccuracy)} (acc ${acc(c.surfaced)}), seed balanced ${pct(c.seed.balancedAccuracy)} (acc ${acc(c.seed)})${meetsCriteria(c) ? ' *meets adoption criteria*' : ''}`
  );
}
console.log(
  `gate>=0.7: ${corpus.gateScoreThreshold.correct}/${corpus.gateScoreThreshold.total}`
);
console.log(
  adopted
    ? `adopted candidate: ${adopted.label}${
        adopted.label === LIVE_LABEL &&
        candidates.some(
          (c) =>
            c.label !== LIVE_LABEL &&
            meetsCriteria(c) &&
            c.surfaced.accuracy.correct > incumbent.surfaced.accuracy.correct
        )
          ? ' (live incumbent retained: challenger margin < 2 rows)'
          : ''
      }`
    : 'adopted candidate: none (no candidate meets all criteria)'
);
console.log(`gate-corpus-eval: report -> ${out}`);

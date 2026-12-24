/** Genome base constants. */

export const constantsBase = {
  TASK_PUNCTUATION_MAP: {
    belief: '.',
    goal: '!',
    question: '?',
    command: ';',
  } as const,
  SOURCE_QUALITY_CONFIDENCE: {
    PRIMARY: 0.9,
    SECONDARY: 0.7,
    GENERAL: 0.55,
    TERTIARY: 0.4,
    LLM_PRIOR: 0.5,
    PEER_AGENT: 0.6,
    SELF_METTA: 0.7,
  } as const,
  // Standing mode per artifact kind (TODO15 §1.3/§1.6): identity kinds reuse
  // payload truth as standing (one field); separate kinds track standing apart.
  ARTIFACT_STANDING_MODES: {
    belief: 'identity',
    skill: 'separate',
    faculty: 'separate',
    rule: 'separate',
    plan: 'separate',
    concept: 'separate',
    policy: 'separate',
    'approval-logic': 'separate',
    'sandbox-config': 'separate',
    'reward-functions': 'separate',
    'autonomy-mode': 'separate',
    'kernel-gates': 'separate',
    'capability-registry': 'separate',
    'risk-thresholds': 'separate',
    'mission-overlay': 'separate',
    head: 'separate',
    doc: 'separate',
  } as const,
  // Checker manifests (TODO15 §1.9/S0.3): graded surface → independent
  // checker. Disjointness is audited by `senars integrity` (trust row):
  // checker imports must stay within allowedImports and outside gradedPaths.
  CHECKER_MANIFESTS: [
    {
      surface: 'kernel',
      checkerId: 'external-runner',
      checkerPaths: ['scripts/verify.ts'],
      allowedImports: [],
      gradedPaths: ['packages/kernel/'],
      vectorSetDigest: '',
    },
    {
      surface: 'logic-verifier',
      checkerId: 'verifier-truth-table',
      checkerPaths: ['src/rules/verifier-truth-table.ts'],
      allowedImports: [
        'packages/util/',
        'packages/kernel/src/truth-constants',
        'packages/terms/',
      ],
      gradedPaths: ['src/logics/'],
      vectorSetDigest: '',
    },
    {
      surface: 'heads',
      checkerId: 'fit-j',
      checkerPaths: ['docs/fit-j/eval-set.jsonl'],
      allowedImports: [],
      gradedPaths: ['src/lm/system-one/head-training.ts', 'src/lm/system-one/train.ts'],
      vectorSetDigest: '94445617cdfa3f45b97d03ca85c5077b071f9b372a2b9cc24c7475fa77596a6b',
    },
    {
      surface: 'standing',
      checkerId: 'standing-law-tests',
      checkerPaths: ['tests/unit/admit/standing.test.ts'],
      allowedImports: [
        'packages/admit/src/standing',
        'packages/kernel/',
        'packages/admit/src/repertoire',
        'packages/schemas/',
        'packages/terms/',
      ],
      gradedPaths: [],
      vectorSetDigest: '',
    },
  ],
  // Standing policies (TODO15 §1.7/S4.1): half-life decay + demote/revert
  // thresholds with hysteresis (first values at first outcome evidence, Q5).
  STANDING_POLICIES: {
    'outcome-evidence-v1': {
      halfLifeMs: 604800000,
      demoteBelow: 0.3,
      revertBelow: 0.1,
      hysteresis: 0.1,
    },
  },
  // Oracle op table (TODO15 §1.5/C26): evidence kind, egress, budget dims per operation.
} as const;

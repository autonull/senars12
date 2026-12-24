/** Genome oracle op table and standard portal declarations. */

export const constantsOracleTables = {
  ORACLE_OP_TABLE: {
    'lm.generateText': { evidenceKind: 'llm-prior', egress: 'network', budgetDims: ['llmCalls'] },
    'lm.generateObject': {
      evidenceKind: 'llm-prior',
      egress: 'network',
      budgetDims: ['llmCalls'],
    },
    'lm.stream': { evidenceKind: 'llm-prior', egress: 'network', budgetDims: ['llmCalls'] },
    'retrieval.query': { evidenceKind: 'retrieval', egress: 'none', budgetDims: ['cycles'] },
    'engine.z3': { evidenceKind: 'solver', egress: 'none', budgetDims: ['derivation'] },
    'engine.clingo': { evidenceKind: 'solver', egress: 'none', budgetDims: ['derivation'] },
    'engine.minisat': { evidenceKind: 'solver', egress: 'none', budgetDims: ['derivation'] },
    'engine.tau-prolog': { evidenceKind: 'solver', egress: 'none', budgetDims: ['derivation'] },
    'engine.metta': { evidenceKind: 'solver', egress: 'none', budgetDims: ['derivation'] },
    'engine.custom': { evidenceKind: 'solver', egress: 'none', budgetDims: ['derivation'] },
    'formalization.nlToFormal': {
      evidenceKind: 'formalization',
      egress: 'none',
      budgetDims: ['derivation'],
    },
    'formalization.formalToNl': {
      evidenceKind: 'formalization',
      egress: 'none',
      budgetDims: ['derivation'],
    },
    'embedding.generate': {
      evidenceKind: 'embedding',
      egress: 'network',
      budgetDims: ['llmCalls'],
    },
    'embedding.rerank': {
      evidenceKind: 'embedding',
      egress: 'network',
      budgetDims: ['llmCalls'],
    },
    'embedding.contrastiveScore': {
      evidenceKind: 'embedding',
      egress: 'network',
      budgetDims: ['llmCalls'],
    },
    'embedding.mineHardNegatives': {
      evidenceKind: 'embedding',
      egress: 'network',
      budgetDims: ['llmCalls'],
    },
    'distillation.record': {
      evidenceKind: 'distillation',
      egress: 'none',
      budgetDims: ['cycles'],
    },
    'distillation.fitCalibration': {
      evidenceKind: 'distillation',
      egress: 'none',
      budgetDims: ['cycles'],
    },
    'distillation.bakeOff': {
      evidenceKind: 'distillation',
      egress: 'none',
      budgetDims: ['cycles'],
    },
    'distillation.validateHead': {
      evidenceKind: 'distillation',
      egress: 'none',
      budgetDims: ['cycles'],
    },
    'distillation.loadLock': {
      evidenceKind: 'distillation',
      egress: 'none',
      budgetDims: ['cycles'],
    },
    'distillation.applyLock': {
      evidenceKind: 'distillation',
      egress: 'none',
      budgetDims: ['cycles'],
    },
    'gbnf.generateGrammar': {
      evidenceKind: 'grammar',
      egress: 'none',
      budgetDims: ['derivation'],
    },
    'gbnf.constrainedGenerate': {
      evidenceKind: 'grammar',
      egress: 'none',
      budgetDims: ['derivation'],
    },
    'gbnf.getActions': { evidenceKind: 'grammar', egress: 'none', budgetDims: ['derivation'] },
    'learnedHead.load': {
      evidenceKind: 'learned-head',
      egress: 'none',
      budgetDims: ['derivation'],
    },
    'learnedHead.evaluate': {
      evidenceKind: 'learned-head',
      egress: 'none',
      budgetDims: ['derivation'],
    },
    'learnedHead.health': {
      evidenceKind: 'learned-head',
      egress: 'none',
      budgetDims: ['derivation'],
    },
    'cascade.groundedness': { evidenceKind: 'cascade', egress: 'none', budgetDims: ['cycles'] },
    'cascade.traceGrade': { evidenceKind: 'cascade', egress: 'none', budgetDims: ['cycles'] },
    'cascade.wakeGate': { evidenceKind: 'cascade', egress: 'none', budgetDims: ['cycles'] },
    'cascade.resourceCharge': { evidenceKind: 'cascade', egress: 'none', budgetDims: ['cycles'] },
    'creditAssignment.mcReturn': {
      evidenceKind: 'credit',
      egress: 'none',
      budgetDims: ['cycles'],
    },
    'creditAssignment.recordMcReturn': {
      evidenceKind: 'credit',
      egress: 'none',
      budgetDims: ['cycles'],
    },
    'creditAssignment.decide': { evidenceKind: 'credit', egress: 'none', budgetDims: ['cycles'] },
    'creditAssignment.step': { evidenceKind: 'credit', egress: 'none', budgetDims: ['cycles'] },
    'creditAssignment.runEpisode': {
      evidenceKind: 'credit',
      egress: 'none',
      budgetDims: ['cycles'],
    },
    'imagination.generate': {
      evidenceKind: 'imagination',
      egress: 'network',
      budgetDims: ['llmCalls'],
    },
    'imagination.run': {
      evidenceKind: 'imagination',
      egress: 'network',
      budgetDims: ['llmCalls'],
    },
    'imagination.profiles': {
      evidenceKind: 'imagination',
      egress: 'network',
      budgetDims: ['llmCalls'],
    },
    'self.mod.tuneKnob': { evidenceKind: 'self-mod', egress: 'none', budgetDims: ['cycles'] },
    'self.mod.switchStrategy': {
      evidenceKind: 'self-mod',
      egress: 'none',
      budgetDims: ['cycles'],
    },
    'self.mod.shadowRun': { evidenceKind: 'self-mod', egress: 'none', budgetDims: ['cycles'] },
    'self.mod.scaffoldCapability': {
      evidenceKind: 'self-mod',
      egress: 'none',
      budgetDims: ['cycles'],
    },
    'self.mod.registerTool': { evidenceKind: 'self-mod', egress: 'none', budgetDims: ['cycles'] },
    'self.mod.registerRule': { evidenceKind: 'self-mod', egress: 'none', budgetDims: ['cycles'] },
    'self.mod.applyFix': { evidenceKind: 'self-mod', egress: 'none', budgetDims: ['cycles'] },
    'transport.cli': { evidenceKind: 'transport', egress: 'network', budgetDims: ['cycles'] },
    'transport.http': { evidenceKind: 'transport', egress: 'network', budgetDims: ['cycles'] },
    'transport.ws': { evidenceKind: 'transport', egress: 'network', budgetDims: ['cycles'] },
    'transport.irc': { evidenceKind: 'transport', egress: 'network', budgetDims: ['cycles'] },
    'transport.mcp': { evidenceKind: 'transport', egress: 'network', budgetDims: ['cycles'] },
    'transport.stdio': { evidenceKind: 'transport', egress: 'network', budgetDims: ['cycles'] },
  },
  // Standard portal definitions (TODO15 §1.6/C46): the 10 core oracle
  // portals + 3 core logics as genome tables (PortalRegistry system deleted;
  // registration survives as per-instance manifest/registry loading).
  STANDARD_PORTAL_ORACLES: [
    {
      id: 'lm.generateText',
      operation: 'lm.generateText',
      provider: 'openai',
      version: '1.0.0',
      description: 'Generate text from LM',
    },
    {
      id: 'lm.generateObject',
      operation: 'lm.generateObject',
      provider: 'openai',
      version: '1.0.0',
      description: 'Generate structured object from LM',
    },
    {
      id: 'lm.stream',
      operation: 'lm.stream',
      provider: 'openai',
      version: '1.0.0',
      description: 'Stream text from LM',
    },
    {
      id: 'formalization.nlToFormal',
      operation: 'formalization.nlToFormal',
      provider: 'internal',
      version: '1.0.0',
      description: 'Natural language to formal terms',
    },
    {
      id: 'formalization.formalToNl',
      operation: 'formalization.formalToNl',
      provider: 'internal',
      version: '1.0.0',
      description: 'Formal terms to natural language',
    },
    {
      id: 'engine.z3',
      operation: 'engine.z3',
      provider: 'z3-wasm',
      version: '1.0.0',
      description: 'Z3 SMT solver (WASM)',
    },
    {
      id: 'engine.clingo',
      operation: 'engine.clingo',
      provider: 'clingo-wasm',
      version: '1.0.0',
      description: 'Clingo ASP solver (WASM)',
    },
    {
      id: 'engine.minisat',
      operation: 'engine.minisat',
      provider: 'minisat-wasm',
      version: '1.0.0',
      description: 'MiniSat SAT solver (WASM)',
    },
    {
      id: 'engine.tau-prolog',
      operation: 'engine.tau-prolog',
      provider: 'tau-prolog',
      version: '1.0.0',
      description: 'Tau Prolog engine',
    },
    {
      id: 'engine.metta',
      operation: 'engine.metta',
      provider: 'metta',
      version: '1.0.0',
      description: 'MeTTa engine',
    },
  ],
  STANDARD_PORTAL_LOGICS: [
    {
      id: 'nal',
      name: 'NAL',
      version: '1.0.0',
      description: 'Non-Axiomatic Logic with temporal extension',
    },
    {
      id: 'axiomatic',
      name: 'Axiomatic',
      version: '1.0.0',
      description: 'Axiomatic logic (SLD resolution + model checking)',
    },
    {
      id: 'fuzzy',
      name: 'Fuzzy',
      version: '1.0.0',
      description: 'Fuzzy logic with membership degrees',
    },
  ],
  // Projection specs (TODO15 §1.4/S2e): declarative admission rules replacing
  // both closure engines. Cross-logic specs carry a handler id (structural
  // transform code, digest-pinned at load); term specs are fnName-driven
  // against the transcribed verifier table with conclusion templates.
} as const;

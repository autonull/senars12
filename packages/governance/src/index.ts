export type {
  AdaptationRecord,
  ProposalActuators,
  ProposalRoute,
  SelfMetaGameEvidence,
  ValidationVerdict,
} from './pipeline';
export {
  GovernancePolicyEngine,
  GovernanceResolver,
  PatchRiskClassifier,
  ProposalRouter,
  SandboxValidator,
} from './pipeline';
// W3: Risk–Verdict Gate Matrix
export {
  evaluateGate,
  evaluateGateFromRisk,
  GATE_DECISIONS,
  type GateDecision,
  isPermitted,
  RISK_CLASSES,
  type RiskClass,
  type RiskVerdict,
  requiredExplanation,
  riskClassOf,
} from './risk-verdict';


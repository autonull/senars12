// W3: Governance-Owned Artifacts & Mission Overlays
export {
  createMissionOverlay,
  GOVERNANCE_ARTIFACT_KINDS,
  type GovernanceArtifact,
  type GovernanceArtifactKind,
  GovernanceArtifactRegistry,
  GovernanceArtifactSchema,
  governanceArtifactRegistry,
  type MissionOverlay,
  MissionOverlayRegistry,
  MissionOverlaySchema,
  missionOverlayRegistry,
} from './artifacts';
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

// W3: Governance Spine — unified autonomy/governance/decision/capability
export {
  createOverlayThroughSpine,
  evaluateThroughSpine,
  GovernanceSpine,
  getCurrentAutonomyMode,
  getOverlayDeltaThroughSpine,
  governanceSpine,
} from './spine';

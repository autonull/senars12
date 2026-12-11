/** Shared types for System One commands. */

/** The self-meta-game surface the `.meta` and `.drive` commands read. */
export interface SelfMetaView {
  readonly id: string;
  readonly cycle?: number;
  readonly observesFocuses?: string[];
  readonly scheduler?: DriveScheduler;
  getGovernanceQueues?(): { validation: number; approval: number };
  getAllKnobs?(): Map<string, unknown>;
  applyProposal?(p: { kind: string; riskTier: string; payload: unknown; correlationId?: string }): {
    applied: boolean;
    reason: string;
  };
}

/** Drive stimulation is routed through the reward gate, never applied directly. */
export interface DriveScheduler {
  readonly rewardGate: {
    process(event: Record<string, unknown>): { accepted: boolean; rejectionReason?: string };
  };
}

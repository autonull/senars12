import type {
  SystemsAvailability,
  SystemsProposalSnapshot,
  SystemsSelfModSnapshot,
} from '@senars/protocol/index';

export const unavailable = (reason: string): SystemsAvailability => ({ available: false, reason });

export const unavailableProposalSnapshot = (reason: string): SystemsProposalSnapshot => ({
  availability: unavailable(reason),
  items: [],
  stats: null,
});

export const unavailableSelfModSnapshot = (reason: string): SystemsSelfModSnapshot => ({
  availability: unavailable(reason),
  enabled: false,
  allowedPaths: [],
});

export const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export const optionalString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined;

export const mapTrace = (trace: unknown[] = []) =>
  trace.slice(-10).map((raw) => {
    const step = raw as { timestamp?: unknown; stepData?: Record<string, unknown> };
    const data = step.stepData ?? {};
    return {
      ...(typeof step.timestamp === 'number' ? { timestamp: step.timestamp } : {}),
      ...(optionalString(data.type) ? { type: String(data.type) } : {}),
      ...(optionalString(data.ruleId) ? { ruleId: String(data.ruleId) } : {}),
      ...(typeof data.duration === 'number' ? { duration: data.duration } : {}),
      ...(typeof data.success === 'boolean' ? { success: data.success } : {}),
      ...(optionalString(data.startTerm) ? { startTerm: String(data.startTerm) } : {}),
      ...(optionalString(data.endTerm) ? { endTerm: String(data.endTerm) } : {}),
      ...(optionalString(data.error) ? { error: String(data.error) } : {}),
    };
  });

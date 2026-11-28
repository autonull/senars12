import type { PatchProposal } from '@senars/schemas/governance';
import type { ObserveProgram } from './programs.js';
export declare const GUARDRAIL_FILES: string[];
export declare function deriveDoNotEdit(program: ObserveProgram): string[];
export declare function classifyRisk(doNotEdit: string[]): 'low' | 'medium' | 'high';
export declare function makeRiskPatch(affectedFiles: string[], agentSignature: string): PatchProposal;
//# sourceMappingURL=task-guardrails.d.ts.map
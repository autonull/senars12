/**
 * Observe contract test suite for CI integration.
 * Separated from test file to avoid duplicate test runs.
 */

import type { ContractTestSuite } from '../../contracts/contract-test-runner';
import { FindingSchema, findingArb } from '../observe-schemas.test';
import { VerdictSchema, verdictArb } from '../observe-schemas.test';
import { CheckResultSchema, checkResultArb } from '../observe-schemas.test';
import { PatchProposalSchema, patchProposalArb } from '../observe-schemas.test';
import { RepairTaskSchema, repairTaskArb } from '../observe-schemas.test';
import { ManifestSchema, manifestArb } from '../observe-schemas.test';
import { MarkSchema, markArb } from '../observe-schemas.test';
import { FrameHashSchema, frameHashArb } from '../observe-schemas.test';
import { testSchemaContract, testRoundTripContract } from '../../contracts/contract-test-runner';

export const observeContractSuite: ContractTestSuite = {
  name: 'Observe Schemas',
  tests: [
    { name: 'FindingSchema contract', fn: () => testSchemaContract(FindingSchema, findingArb, 1000) },
    { name: 'FindingSchema round-trip', fn: () => testRoundTripContract(FindingSchema, findingArb, 1000) },
    { name: 'VerdictSchema contract', fn: () => testSchemaContract(VerdictSchema, verdictArb, 1000) },
    { name: 'VerdictSchema round-trip', fn: () => testRoundTripContract(VerdictSchema, verdictArb, 1000) },
    { name: 'CheckResultSchema contract', fn: () => testSchemaContract(CheckResultSchema, checkResultArb, 1000) },
    { name: 'CheckResultSchema round-trip', fn: () => testRoundTripContract(CheckResultSchema, checkResultArb, 1000) },
    { name: 'PatchProposalSchema contract', fn: () => testSchemaContract(PatchProposalSchema, patchProposalArb, 1000) },
    { name: 'PatchProposalSchema round-trip', fn: () => testRoundTripContract(PatchProposalSchema, patchProposalArb, 1000) },
    { name: 'RepairTaskSchema contract', fn: () => testSchemaContract(RepairTaskSchema, repairTaskArb, 1000) },
    { name: 'RepairTaskSchema round-trip', fn: () => testRoundTripContract(RepairTaskSchema, repairTaskArb, 1000) },
    { name: 'ManifestSchema contract', fn: () => testSchemaContract(ManifestSchema, manifestArb, 1000) },
    { name: 'ManifestSchema round-trip', fn: () => testRoundTripContract(ManifestSchema, manifestArb, 1000) },
    { name: 'MarkSchema contract', fn: () => testSchemaContract(MarkSchema, markArb, 1000) },
    { name: 'MarkSchema round-trip', fn: () => testRoundTripContract(MarkSchema, markArb, 1000) },
    { name: 'FrameHashSchema contract', fn: () => testSchemaContract(FrameHashSchema, frameHashArb, 1000) },
    { name: 'FrameHashSchema round-trip', fn: () => testRoundTripContract(FrameHashSchema, frameHashArb, 1000) },
  ],
};
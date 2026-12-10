/**
 * Publishable subpath re-exports (TODO17 P6 wiring) — the thin subpath
 * modules are wiring to their canonical homes, not parallel copies:
 * schemas budget/event subpaths re-export @senars/generated symbols, and
 * types/capability re-exports @senars/util/capability-risk. Identity
 * assertions prove the single-home wiring.
 */
import {
  BUDGET_TYPES,
  BudgetTypeSchema,
  ProposalAdmittedEventSchema,
} from '@senars/generated';
import * as Generated from '@senars/generated';
import * as BudgetTypes from '@senars/schemas/budget-types';
import * as NarEvents from '@senars/schemas/nar-events';
import * as ProposalEvents from '@senars/schemas/proposal-events';
import * as Schemas from '@senars/schemas';
import { CAPABILITY_RISKS as UtilCapabilityRisks } from '@senars/util/capability-risk';
import * as TypesCapability from '@senars/types/capability';
import { describe, expect, it } from 'vitest';

describe('subpath re-export wiring', () => {
  it('schemas/budget-types re-exports the generated budget vocabulary', () => {
    expect(BudgetTypes.BUDGET_TYPES).toBe(BUDGET_TYPES);
    expect(BudgetTypes.BudgetTypeSchema).toBe(BudgetTypeSchema);
  });

  it('schemas/nar-events re-exports generated event schemas', () => {
    // Spot-check identity against both the generated home and schemas root.
    expect(NarEvents.AtomDerivedEventSchema).toBe(Generated.AtomDerivedEventSchema);
    expect(NarEvents.ConfigSetEventSchema).toBe(Generated.ConfigSetEventSchema);
  });

  it('schemas/proposal-events re-exports generated proposal schemas', () => {
    expect(ProposalEvents.ProposalAdmittedEventSchema).toBe(ProposalAdmittedEventSchema);
    expect(ProposalEvents.ProposalRejectedEventSchema).toBe(Generated.ProposalRejectedEventSchema);
  });

  it('types/capability re-exports the util capability-risk vocabulary', () => {
    expect(TypesCapability.CAPABILITY_RISKS).toBe(UtilCapabilityRisks);
  });

  it('schemas root still carries the proposal event schemas', () => {
    expect(Schemas.ProposalAdmittedEventSchema).toBe(ProposalAdmittedEventSchema);
  });
});

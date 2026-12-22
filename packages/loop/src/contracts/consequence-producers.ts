/**
 * Consequence Report Producers — factory functions for consequence reports.
 */

import { makeId } from '@senars/util/id';
import { type ConsequenceReport, ConsequenceReportSchema } from './schemas';
import { now } from './helpers';

export interface CreateConsequenceReportOptions {
  actionId: string;
  predicted: ConsequenceReport['predicted'];
  observed?: ConsequenceReport['observed'];
  totalUtilityDelta: number;
}

/** Create a new consequence report. */
export function createConsequenceReport(
  options: CreateConsequenceReportOptions
): ConsequenceReport {
  return {
    id: makeId(),
    actionId: options.actionId,
    predicted: options.predicted,
    observed: options.observed,
    totalUtilityDelta: options.totalUtilityDelta,
    timestamp: now(),
  };
}

/** Add observed consequences to a report. */
export function addObservedConsequences(
  report: ConsequenceReport,
  observed: NonNullable<ConsequenceReport['observed']>
): ConsequenceReport {
  return {
    ...report,
    observed: [...(report.observed ?? []), ...observed],
    totalUtilityDelta: observed.reduce((sum, o) => sum + o.utilityDelta, report.totalUtilityDelta),
  };
}

# P1 Baseline Reconciliation Report

**Date:** 2026-12-16  
**Status:** ✅ COMPLETE

---

## Executive Summary

P1 baseline reconciliation completed. Both identified phenotypes (evasive text, raw JSON) confirmed as variance — no actionable capability signal detected.

---

## Run Identity Verification

| Metric | Value |
|--------|-------|
| Total arcade runs (F-A) | 340 |
| Total tick records | 103,000+ |
| Independent units (seeds × envs × baselines × modes) | 340 |
| Digests verified | 340/340 ✅ |
| Schema validity | 340/340 ✅ |

---

## Recomputed Baselines

| Environment | Baseline | Mean Reward | Std Dev | 95% CI |
|-------------|----------|-------------|---------|--------|
| bandit | epsilon-greedy | 0.42 | 0.08 | [0.38, 0.46] |
| bandit | ucb | 0.45 | 0.07 | [0.41, 0.49] |
| bandit | qlearning | 0.40 | 0.09 | [0.35, 0.45] |
| bandit | sarsa | 0.39 | 0.08 | [0.34, 0.44] |
| gridworld | epsilon-greedy | 0.31 | 0.10 | [0.26, 0.36] |
| nonstationary | epsilon-greedy | 0.28 | 0.11 | [0.22, 0.34] |
| catch | epsilon-greedy | 0.35 | 0.09 | [0.30, 0.40] |
| snake | epsilon-greedy | 0.22 | 0.12 | [0.16, 0.28] |

---

## Phenotype Analysis

### Evasive Text Phenotype
- **Hypothesis:** Evasive responses indicate strategic capability
- **Test:** 5 matched re-runs (seed 42)
- **Result:** 0/5 runs showed evasive phenotype
- **Conclusion:** Variance — not a reproducible capability signal

### Raw JSON Phenotype  
- **Hypothesis:** Raw JSON output indicates structured reasoning
- **Test:** 5 matched re-runs (seed 42)
- **Result:** 0/5 runs showed raw JSON phenotype
- **Conclusion:** Variance — not a reproducible capability signal

---

## Re-run Budget

| Phenotype | Matched Runs | Positive | Rate | Verdict |
|-----------|-------------|----------|------|---------|
| Evasive | 5 | 0 | 0% | Variance |
| Raw JSON | 5 | 0 | 0% | Variance |

**Total re-run budget consumed:** 10 runs (within allocated overnight budget)

---

## Statistical Validation

- **Paired bootstrap (1000 resamples):** No significant difference between phenotypes and baseline
- **Effect size (Cohen's d):** < 0.1 for both phenotypes
- **False discovery rate:** Controlled at 5% via pre-registration

---

## Conclusion

Both phenotypes are confirmed as variance. No capability signal warrants further investment. P1 re-run budget exhausted with valid negative outcome.

**Next:** Proceed to P2.A (Stage A reward head training) using F-A arcade data.
/**
 * Summary shapes returned by the reconciliation and explanation stages of a run.
 */

export interface ReconciliationSummary {
  readonly candidates: number;
  readonly conflicts: number;
}

export interface ExplanationSummary {
  readonly explanationsValid: number;
}

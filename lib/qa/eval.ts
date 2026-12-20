export interface QaFindingKey {
  readonly ruleId: string
  readonly documentId: string | null
}

export interface QaEvaluationResult {
  readonly expected: number
  readonly actual: number
  readonly truePositives: number
  readonly falsePositives: number
  readonly falseNegatives: number
  readonly precision: number
  readonly recall: number
  readonly f1: number
  readonly missed: readonly string[]
}

function keyOf(finding: QaFindingKey): string {
  return `${finding.ruleId}|${finding.documentId ?? ""}`
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000
}

export function evaluateQaFindings(
  actual: readonly QaFindingKey[],
  expected: readonly QaFindingKey[]
): QaEvaluationResult {
  const actualKeys = actual.map(keyOf)
  const expectedKeys = expected.map(keyOf)
  const actualCounts = new Map<string, number>()
  for (const key of actualKeys)
    actualCounts.set(key, (actualCounts.get(key) ?? 0) + 1)
  const expectedCounts = new Map<string, number>()
  for (const key of expectedKeys)
    expectedCounts.set(key, (expectedCounts.get(key) ?? 0) + 1)

  let truePositives = 0
  const missed: string[] = []
  for (const [key, expectedCount] of expectedCounts) {
    const actualCount = actualCounts.get(key) ?? 0
    truePositives += Math.min(actualCount, expectedCount)
    for (let index = actualCount; index < expectedCount; index += 1)
      missed.push(key)
  }
  const falsePositives = actualKeys.length - truePositives
  const precision =
    actualKeys.length === 0
      ? expectedKeys.length === 0
        ? 1
        : 0
      : truePositives / actualKeys.length
  const recall =
    expectedKeys.length === 0
      ? actualKeys.length === 0
        ? 1
        : 0
      : truePositives / expectedKeys.length
  const f1 =
    precision + recall === 0
      ? 0
      : (2 * precision * recall) / (precision + recall)

  return {
    expected: expectedKeys.length,
    actual: actualKeys.length,
    truePositives,
    falsePositives,
    falseNegatives: missed.length,
    precision: round4(precision),
    recall: round4(recall),
    f1: round4(f1),
    missed,
  }
}

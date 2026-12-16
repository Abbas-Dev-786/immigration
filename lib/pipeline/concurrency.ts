/**
 * Bounded worker pool.
 *
 * Invariants (tested):
 *   - at most `limit` workers run at any time,
 *   - results are returned in input order,
 *   - a rejected worker never aborts the remaining items (it is reported as
 *     `{ ok: false, error }` for that item),
 *   - `limit < 1` throws a RangeError,
 *   - empty input resolves to an empty array.
 */

export type SettledItemResult<TItem, TResult> =
  | { readonly ok: true; readonly item: TItem; readonly index: number; readonly value: TResult }
  | { readonly ok: false; readonly item: TItem; readonly index: number; readonly error: unknown };

export async function mapWithConcurrency<TItem, TResult>(
  items: readonly TItem[],
  limit: number,
  worker: (item: TItem, index: number) => Promise<TResult>,
): Promise<Array<SettledItemResult<TItem, TResult>>> {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError("mapWithConcurrency requires a positive integer limit.");
  }
  if (items.length === 0) return [];

  const results = new Array<SettledItemResult<TItem, TResult>>(items.length);
  let nextIndex = 0;

  const runWorker = async (): Promise<void> => {
    for (;;) {
      const currentIndex = nextIndex;
      if (currentIndex >= items.length) return;
      nextIndex += 1;

      const item = items[currentIndex];
      try {
        const value = await worker(item, currentIndex);
        results[currentIndex] = { ok: true, item, index: currentIndex, value };
      } catch (error) {
        results[currentIndex] = { ok: false, item, index: currentIndex, error };
      }
    }
  };

  const workerCount = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));

  return results;
}

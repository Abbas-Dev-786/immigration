import { describe, expect, it } from "vitest";

import { mapWithConcurrency } from "@/lib/pipeline/concurrency";

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

describe("mapWithConcurrency", () => {
  it("never exceeds the concurrency limit and returns results in input order", async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const items = [1, 2, 3, 4, 5, 6, 7, 8];

    const results = await mapWithConcurrency(items, 3, async (item) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await delay(4 + (item % 3));
      inFlight -= 1;
      return item * 2;
    });

    expect(maxInFlight).toBe(3);
    expect(results.map((result) => (result.ok ? result.value : null))).toEqual(
      items.map((item) => item * 2),
    );
    expect(results.map((result) => result.index)).toEqual(items.map((_, index) => index));
  });

  it("continues after a worker rejection and reports the failure for that item", async () => {
    const results = await mapWithConcurrency(["a", "b", "c"], 2, async (item) => {
      if (item === "b") throw new Error("boom");
      return item.toUpperCase();
    });

    expect(results[0]).toMatchObject({ ok: true, value: "A" });
    expect(results[1]?.ok).toBe(false);
    expect(results[2]).toMatchObject({ ok: true, value: "C" });
  });

  it("runs one item at a time when the limit is 1", async () => {
    let inFlight = 0;
    let maxInFlight = 0;

    await mapWithConcurrency([1, 2, 3, 4], 1, async () => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await delay(2);
      inFlight -= 1;
      return true;
    });

    expect(maxInFlight).toBe(1);
  });

  it("rejects a non-positive or non-integer limit", async () => {
    await expect(mapWithConcurrency([1], 0, async () => 1)).rejects.toThrow(RangeError);
    await expect(mapWithConcurrency([1], 1.5, async () => 1)).rejects.toThrow(RangeError);
  });

  it("resolves an empty input to an empty array", async () => {
    expect(await mapWithConcurrency([], 4, async () => 1)).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";

import { formatSseEvent, parseRunStreamEvent } from "@/lib/pipeline/events";
import { parseSseBuffer } from "@/lib/sse";

describe("parseSseBuffer", () => {
  it("parses complete frames and returns a trailing partial frame as rest", () => {
    const frameOne = formatSseEvent({
      type: "document_started",
      documentId: "d1",
      filename: "D1.pdf",
    });
    const frameTwo = formatSseEvent({
      type: "document_completed",
      documentId: "d1",
      filename: "D1.pdf",
      durationMs: 12,
      mentions: 1,
      facts: 4,
    });
    const partial = frameTwo.slice(0, 10);

    const { events, rest } = parseSseBuffer(`: ping\n\n${frameOne}${partial}`);

    expect(events).toHaveLength(1);
    expect(events[0]?.event).toBe("document_started");
    expect(parseRunStreamEvent(events[0]?.data ?? "")).toMatchObject({
      type: "document_started",
      documentId: "d1",
    });
    expect(rest).toBe(partial);
  });

  it("parses the frame once the remaining chunk arrives", () => {
    const frame = formatSseEvent({ type: "stage", stage: "reconcile" });
    const first = parseSseBuffer(frame.slice(0, 12));
    expect(first.events).toHaveLength(0);

    const second = parseSseBuffer(first.rest + frame.slice(12));
    expect(second.events).toHaveLength(1);
    expect(parseRunStreamEvent(second.events[0]?.data ?? "")).toEqual({
      type: "stage",
      stage: "reconcile",
    });
  });

  it("ignores comment-only frames and unknown payloads", () => {
    const { events } = parseSseBuffer(": ping\n\n");
    expect(events).toHaveLength(0);
    expect(parseRunStreamEvent("not json")).toBeNull();
    expect(parseRunStreamEvent(JSON.stringify({ type: "mystery" }))).toBeNull();
  });
});

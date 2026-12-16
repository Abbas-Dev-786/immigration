/**
 * Minimal Server-Sent Events frame parser (pure; shared by the client hook and
 * unit tests). Splits a decoded text buffer into complete `{ event, data }`
 * frames and returns the trailing partial frame as `rest`.
 */

export interface ParsedSseEvent {
  readonly event: string;
  readonly data: string;
}

export function parseSseBuffer(buffer: string): { events: ParsedSseEvent[]; rest: string } {
  const normalized = buffer.replace(/\r\n/g, "\n");
  const chunks = normalized.split("\n\n");
  const rest = chunks.pop() ?? "";

  const events: ParsedSseEvent[] = [];
  for (const chunk of chunks) {
    let event = "message";
    const dataLines: string[] = [];

    for (const line of chunk.split("\n")) {
      if (line.startsWith(":") || line.length === 0) continue;
      if (line.startsWith("event:")) {
        event = line.slice("event:".length).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice("data:".length).trimStart());
      }
    }

    if (dataLines.length > 0) {
      events.push({ event, data: dataLines.join("\n") });
    }
  }

  return { events, rest };
}

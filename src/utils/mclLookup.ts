/**
 * Session cache for MCL section lookups in chat (PIP-1420). Pure apart from the
 * `resolve` function it is given, so the hook and the tests share one copy.
 */
import type { MclDocs, MclResolution } from "./mclReferences.ts";

export type ResolveSections = (sections: string[]) => Promise<Map<string, MclResolution>>;

export interface MclLookup {
  /** Look up the sections not known yet; sections already being fetched are awaited. */
  lookUp(sections: string[]): Promise<void>;
  /** What is known about these sections. Unknown sections are absent. */
  knownDocs(sections: string[]): MclDocs;
}

export function createMclLookup(
  resolve: ResolveSections,
  onMissing: (section: string) => void = () => {}
): MclLookup {
  // Records do not change under a chat, so a section is asked for once
  // however many answers name it.
  const resolved = new Map<string, MclResolution | null>();
  // Several bubbles mounting together (a document chat) wait on the same
  // request instead of each sending their own.
  const inFlight = new Map<string, Promise<void>>();

  async function lookUp(sections: string[]): Promise<void> {
    const pending = [...new Set(sections)].filter((section) => !resolved.has(section));
    const fresh = pending.filter((section) => !inFlight.has(section));
    if (fresh.length > 0) {
      const request = resolve(fresh).then((found) => {
        for (const section of fresh) {
          const resolution = found.get(section) ?? null;
          resolved.set(section, resolution);
          if (!resolution) onMissing(section);
        }
      });
      // Cleared either way: a failed lookup is retried by the next call.
      const settled = request.finally(() => {
        for (const section of fresh) inFlight.delete(section);
      });
      for (const section of fresh) inFlight.set(section, settled);
    }
    const waits = new Set(
      pending.map((section) => inFlight.get(section)).filter((wait) => wait !== undefined)
    );
    await Promise.all(waits);
  }

  function knownDocs(sections: string[]): MclDocs {
    const docs = new Map<string, MclResolution | null>();
    for (const section of sections) {
      if (resolved.has(section)) docs.set(section, resolved.get(section) ?? null);
    }
    return docs;
  }

  return { lookUp, knownDocs };
}

export type LessonBlock =
  | { type: "heading"; text: string }
  | { type: "bullets"; items: string[] }
  | { type: "paragraph"; text: string };

export function parseLessonContent(raw: string): LessonBlock[] {
  const rawBlocks = raw.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const result: LessonBlock[] = [];

  for (const block of rawBlocks) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);

    if (lines[0]?.startsWith("## ")) {
      result.push({ type: "heading", text: lines[0].replace(/^## /, "") });
      const rest = lines.slice(1);
      if (rest.length > 0) {
        if (rest.every((l) => l.startsWith("- "))) {
          result.push({ type: "bullets", items: rest.map((l) => l.replace(/^- /, "")) });
        } else {
          result.push({ type: "paragraph", text: rest.join(" ") });
        }
      }
      continue;
    }

    if (lines.every((l) => l.startsWith("- "))) {
      result.push({ type: "bullets", items: lines.map((l) => l.replace(/^- /, "")) });
      continue;
    }
    result.push({ type: "paragraph", text: block });
  }

  return result;
}

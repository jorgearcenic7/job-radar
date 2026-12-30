/** Bloques de una descripción en texto, para mostrarla con su estructura. */
export type Block =
  | { kind: "heading" | "paragraph"; text: string }
  | { kind: "list"; items: string[] };

const BULLET = /^\s*[-•*·–]\s+/;
const MAX_HEADING = 70;

/** Una línea corta y sin punto final, seguida de más texto, es un título. */
function isHeading(line: string, next: string | undefined): boolean {
  return next !== undefined && line.length <= MAX_HEADING && !/[.;,!]$/.test(line);
}

export function describeBlocks(text: string): Block[] {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const blocks: Block[] = [];

  lines.forEach((line, index) => {
    if (BULLET.test(line)) {
      const item = line.replace(BULLET, "");
      const last = blocks.at(-1);
      if (last?.kind === "list") last.items.push(item);
      else blocks.push({ kind: "list", items: [item] });
      return;
    }
    // Dos líneas cortas seguidas son texto partido, no dos títulos.
    const heading = isHeading(line, lines[index + 1]) && blocks.at(-1)?.kind !== "heading";
    blocks.push({ kind: heading ? "heading" : "paragraph", text: line });
  });
  return blocks;
}

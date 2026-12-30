import { describeBlocks, type Block } from "../offers/description.ts";
import { compactName, shortName } from "./name.ts";

const ABOUT = /^(?:about (?:us|the company|our company)|who we are|company (?:description|overview)|sobre (?:nosotros|nosotras|la empresa)|qui[eé]nes somos)\b/i;
const BENEFITS = /\b(?:benefits|perks|what we offer|we offer|what(?:['’]s| is) in it for you|what you(?:['’]ll| will) get|beneficios|ofrecemos|qu[eé] te ofrecemos|ventajas)\b/i;

const MIN_PARAGRAPH = 60;
const MAX_ABOUT = 700;
const MAX_BENEFIT = 160;
const MAX_BENEFITS = 12;

/** Bloques que hay bajo cada título que cumple la condición. */
function under(blocks: Block[], matches: (heading: string) => boolean): Block[] {
  let inside = false;
  return blocks.filter((block) => {
    if (block.kind !== "heading") return inside;
    inside = matches(block.text);
    return false;
  });
}

const key = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Textos de más a menos repetidos; los que se repiten son de la empresa y no del puesto. */
function byFrequency(texts: string[][]): string[] {
  const counts = new Map<string, { text: string; offers: number }>();
  for (const offer of texts) {
    for (const text of new Map(offer.map((item) => [key(item), item])).values()) {
      const found = counts.get(key(text));
      if (found) found.offers += 1;
      else counts.set(key(text), { text, offers: 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.offers - a.offers).map(({ text }) => text);
}

function cut(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const sentence = text.slice(0, limit).lastIndexOf(". ");
  return sentence > limit / 3 ? text.slice(0, sentence + 1) : `${text.slice(0, limit).trimEnd()}…`;
}

/** Cómo se presenta la empresa y qué ofrece, con las palabras de sus ofertas. */
export function readCompanySections(
  company: string,
  descriptions: string[],
): { about: string | null; benefits: string[] } {
  const offers = descriptions.map(describeBlocks);
  const isAbout = (heading: string) => {
    if (ABOUT.test(heading)) return true;
    const name = /^(?:about|sobre|join|why)\s+(.+?)[:?]?$/i.exec(heading)?.[1];
    return name !== undefined && compactName(name) === compactName(shortName(company));
  };

  const [about] = byFrequency(offers.map((blocks) =>
    under(blocks, isAbout).flatMap((block) =>
      block.kind === "paragraph" && block.text.length >= MIN_PARAGRAPH ? [block.text] : []).slice(0, 1)));
  const benefits = byFrequency(offers.map((blocks) =>
    under(blocks, (heading) => BENEFITS.test(heading)).flatMap((block) =>
      block.kind === "list" ? block.items.filter((item) => item.length <= MAX_BENEFIT) : [])));

  return { about: about ? cut(about, MAX_ABOUT) : null, benefits: benefits.slice(0, MAX_BENEFITS) };
}

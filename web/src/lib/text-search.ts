/** Palabras que no distinguen una oferta de otra. */
const IGNORED = new Set(["de", "del", "la", "el", "los", "las", "en", "para", "y", "con", "the", "of", "in", "and"]);

/** Los títulos están casi siempre en inglés; quien busca escribe a menudo en español. */
const TRANSLATIONS: readonly (readonly [RegExp, string])[] = [
  [/^ingenier[oa]s?$/, "engineer"],
  [/^datos$/, "data"],
  [/^ia$/, "ai"],
  [/^analistas?$/, "analyst"],
  [/^cientific[oa]s?$/, "scientist"],
  [/^(desarrollador|programador)(a|es|as)?$/, "developer"],
  [/^arquitect[oa]s?$/, "architect"],
  [/^consultor(a|es|as)?$/, "consultant"],
  [/^remoto$/, "remote"],
  [/^espana$/, "spain"],
];
const MAX_WORDS = 8;
/** «ia» o «ml» sueltas aparecen dentro de muchas palabras: solo valen al principio. */
const SHORT_WORD = 3;

const ACCENTS = { from: "áàéèíóòúüñç", to: "aaeeioouunc" };

/** Texto SQL donde se busca, sin acentos ni mayúsculas. */
export const SEARCHED_TEXT = `translate(lower(concat_ws(' ', title, company, location)), '${ACCENTS.from}', '${ACCENTS.to}')`;

const literal = (word: string) => {
  const escaped = word.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
  return word.length <= SHORT_WORD && /^[a-z0-9]/.test(word) ? `\\m${escaped}` : escaped;
};

/**
 * Una expresión de PostgreSQL por palabra; la oferta tiene que cumplirlas todas,
 * en cualquier orden. Lo que se escribe va siempre escapado.
 */
export function searchPatterns(query: string): string[] {
  const words = query
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .split(/[\s,;/|]+/)
    .filter(Boolean);
  const useful = words.filter((word) => !IGNORED.has(word));

  return [...new Set(useful.length > 0 ? useful : words)].slice(0, MAX_WORDS).map((word) => {
    const translated = TRANSLATIONS.find(([spanish]) => spanish.test(word))?.[1];
    return translated ? `(${literal(word)}|${literal(translated)})` : literal(word);
  });
}

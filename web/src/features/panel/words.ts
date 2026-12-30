/** Palabras sin acentos ni mayúsculas; conserva «c++» y «c#». */
export const words = (text: string): string[] =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/[^\p{L}\p{N}+#]+/u)
    .filter(Boolean);

/** El texto contiene la expresión con palabras completas y seguidas. */
export function mentions(text: string[], phrase: string): boolean {
  const target = words(phrase);
  return (
    target.length > 0 &&
    text.some((_, start) => target.every((word, offset) => text[start + offset] === word))
  );
}

export type CvContact = Partial<Record<"fullName" | "email" | "phone" | "linkedinUrl" | "githubUrl", string>>;

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
/** Con prefijo internacional, o nueve cifras como los números españoles. */
const PHONE = /(?:\+|\b00)\d[\d\s().-]{7,16}\d|\b[6-9]\d{2}(?:[\s.-]?\d{3}){2}\b|\b[6-9]\d{2}(?:[\s.-]?\d{2}){3}\b/;
const LINKEDIN = /linkedin\.com\/in\/[\w%-]+/i;
const GITHUB = /github\.com\/[\w-]+/i;
const NAME = /^\p{Lu}[\p{L}'’.-]*(?:\s+\p{L}[\p{L}'’.-]*){1,4}$/u;
const NOT_A_NAME = /curr[ií]cul|vitae|resume|perfil|profile|engineer|ingenier|developer|analyst/i;

const titleCase = (text: string) =>
  text.toLowerCase().replace(/(^|[\s'’-])\p{L}/gu, (start) => start.toUpperCase());

/** Datos de contacto que se reconocen sin duda; lo demás queda sin rellenar. */
export function contactFromCv(text: string): CvContact {
  const firstLine = text.split("\n").map((line) => line.trim()).find(Boolean) ?? "";
  const isName = NAME.test(firstLine) && !NOT_A_NAME.test(firstLine);
  const linkedin = LINKEDIN.exec(text)?.[0];
  const github = GITHUB.exec(text)?.[0];
  const found: CvContact = {
    fullName: isName ? (firstLine === firstLine.toUpperCase() ? titleCase(firstLine) : firstLine) : undefined,
    email: EMAIL.exec(text)?.[0],
    phone: PHONE.exec(text)?.[0].trim(),
    linkedinUrl: linkedin && `https://www.${linkedin}`,
    githubUrl: github && `https://${github}`,
  };
  return Object.fromEntries(Object.entries(found).filter(([, value]) => value));
}

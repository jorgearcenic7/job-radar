export type StoredCv = { text: string; fileName: string | null; savedAt: string };
export type LibraryCv = StoredCv & { id: string };
/** Los CV de una cuenta. `activeId` es el que se compara con las ofertas. */
export type CvLibrary = { cvs: LibraryCv[]; activeId: string | null };

export const MAX_CVS = 5;
export const EMPTY_LIBRARY: CvLibrary = { cvs: [], activeId: null };

/** Antes se guardaba un único CV en la misma clave: se conserva como el primero. */
export function toLibrary(value: CvLibrary | StoredCv | undefined): CvLibrary {
  if (!value) return EMPTY_LIBRARY;
  if ("cvs" in value) return value;
  return { cvs: [{ ...value, id: value.savedAt }], activeId: value.savedAt };
}

export const activeCv = ({ cvs, activeId }: CvLibrary): LibraryCv | null =>
  cvs.find(({ id }) => id === activeId) ?? null;

/** Un archivo con el mismo nombre es una versión nueva y sustituye a la anterior. */
export function addCv(library: CvLibrary, cv: LibraryCv): CvLibrary {
  const same = cv.fileName ? library.cvs.findIndex(({ fileName }) => fileName === cv.fileName) : -1;
  if (same < 0 && library.cvs.length >= MAX_CVS) return library;
  const cvs = same < 0 ? [...library.cvs, cv] : library.cvs.with(same, cv);
  return { cvs, activeId: cv.id };
}

export function withoutCv({ cvs, activeId }: CvLibrary, id: string): CvLibrary {
  const rest = cvs.filter((cv) => cv.id !== id);
  return { cvs: rest, activeId: activeId === id ? (rest[0]?.id ?? null) : activeId };
}

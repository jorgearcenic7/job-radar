import { activeCv, EMPTY_LIBRARY, toLibrary, type CvLibrary, type LibraryCv, type StoredCv } from "./cv-library.ts";

/*
CV guardados solo en este navegador (IndexedDB), separados por cuenta. Nunca se
envía al servidor (ADR 0005). En modo privado, o con el almacenamiento
bloqueado, las lecturas devuelven null y la aplicación pide el CV otra vez.
*/

const DATABASE = "job-radar";
const STORE = "cv";

function openStore(mode: IDBTransactionMode): Promise<IDBObjectStore> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const transaction = request.result.transaction(STORE, mode);
      transaction.oncomplete = transaction.onabort = () => request.result.close();
      resolve(transaction.objectStore(STORE));
    };
  });
}

function settled<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadLibrary(userId: string): Promise<CvLibrary> {
  try {
    const store = await openStore("readonly");
    return toLibrary(await settled<CvLibrary | StoredCv | undefined>(store.get(userId)));
  } catch {
    return EMPTY_LIBRARY;
  }
}

/** El CV en uso. */
export const loadCv = async (userId: string): Promise<LibraryCv | null> =>
  activeCv(await loadLibrary(userId));

/** Lee y escribe en la misma transacción: otra pestaña no puede pisar el cambio. */
export async function updateLibrary(
  userId: string,
  change: (library: CvLibrary) => CvLibrary,
): Promise<CvLibrary> {
  const store = await openStore("readwrite");
  const library = change(toLibrary(await settled<CvLibrary | StoredCv | undefined>(store.get(userId))));
  await settled(store.put(library, userId));
  return library;
}

export async function removeAllCvs(userId: string): Promise<void> {
  await settled((await openStore("readwrite")).delete(userId));
}

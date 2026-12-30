/*
CV guardado solo en este navegador (IndexedDB), separado por cuenta. Nunca se
envía al servidor (ADR 0005). En modo privado, o con el almacenamiento
bloqueado, las lecturas devuelven null y la aplicación pide el CV otra vez.
*/
export type StoredCv = { text: string; fileName: string | null; savedAt: string };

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

export async function loadCv(userId: string): Promise<StoredCv | null> {
  try {
    const store = await openStore("readonly");
    return (await settled<StoredCv | undefined>(store.get(userId))) ?? null;
  } catch {
    return null;
  }
}

export async function saveCv(userId: string, cv: StoredCv): Promise<void> {
  await settled((await openStore("readwrite")).put(cv, userId));
}

export async function removeCv(userId: string): Promise<void> {
  await settled((await openStore("readwrite")).delete(userId));
}

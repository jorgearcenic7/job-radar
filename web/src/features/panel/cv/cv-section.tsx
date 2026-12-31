"use client";

import { useState } from "react";

import { acceptAttribute } from "@/features/ats/cv-import/index";
import { useCvInput } from "@/features/ats/presentation/use-cv-input";

import { FormMessage } from "../form-controls";
import { SettingsHeader } from "../setting";
import { addCv, MAX_CVS, withoutCv, type CvLibrary } from "./cv-library";
import { updateLibrary } from "./cv-store";

const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "long" });
const ignoreChange = () => undefined;

export function CvSection({ userId, library, onChange }: { userId: string; library: CvLibrary | undefined; onChange: (library: CvLibrary) => void }) {
  const input = useCvInput(ignoreChange);
  const [pasting, setPasting] = useState(false);
  const [failed, setFailed] = useState(false);

  const cvs = library?.cvs ?? [];
  const full = cvs.length >= MAX_CVS;

  async function update(change: (library: CvLibrary) => CvLibrary) {
    try {
      onChange(await updateLibrary(userId, change));
      setFailed(false);
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  }

  async function store() {
    const cv = {
      id: crypto.randomUUID(),
      text: input.text.trim(),
      fileName: input.fileName ?? null,
      savedAt: new Date().toISOString(),
    };
    if (await update((current) => addCv(current, cv))) {
      input.clear();
      setPasting(false);
    }
  }

  return (
    <section className="card grid gap-5">
      <SettingsHeader title="CV">
        Guarda hasta {MAX_CVS}, por ejemplo uno en inglés y otro en español, y elige con cuál se comparan
        las ofertas. Se quedan en este navegador: no se envían a Job Radar, y en otro dispositivo
        tendrás que añadirlos también.
      </SettingsHeader>

      {cvs.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {cvs.map(({ id, fileName, savedAt }) => {
            const name = fileName ?? "CV pegado como texto";
            return (
              <li key={id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2">
                <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 text-sm">
                  <input
                    type="radio"
                    name="active-cv"
                    className="size-4 shrink-0 accent-brand"
                    checked={id === library?.activeId}
                    onChange={() => void update((current) => ({ ...current, activeId: id }))}
                  />
                  <span className="min-w-0">
                    <strong className="block break-words">{name}</strong>
                    <span className="text-muted">
                      {id === library?.activeId ? "En uso. " : ""}Guardado el {dateFormat.format(new Date(savedAt))}
                    </span>
                  </span>
                </label>
                <button type="button" className="btn-quiet" aria-label={`Quitar ${name}`} onClick={() => void update((current) => withoutCv(current, id))}>
                  Quitar
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {full && <p className="note">Has llegado al máximo de {MAX_CVS}. Quita uno para añadir otro.</p>}

      {library && !full && (
        <div className="grid gap-4">
          <label className="dropzone">
            <strong>{cvs.length > 0 ? "Añade otro CV" : "Elige tu CV o arrástralo aquí"}</strong>
            <span>PDF, DOCX o TXT</span>
            <input
              type="file"
              className="absolute inset-0 cursor-pointer opacity-0 file:cursor-pointer"
              accept={`${acceptAttribute},.txt,text/plain`}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) void input.importFile(file);
              }}
            />
          </label>
          {input.importing && <FormMessage ok>Leyendo {input.importing}…</FormMessage>}
          {input.confirmation && (
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <p>El PDF tiene {input.confirmation.pageCount} páginas. ¿Lo leo entero?</p>
              <button type="button" className="btn" onClick={() => void input.confirmImport()}>Leer PDF</button>
              <button type="button" className="btn-quiet" onClick={input.cancelImport}>Cancelar</button>
            </div>
          )}
          {input.notice && <FormMessage ok={!input.notice.error}>{input.notice.message}</FormMessage>}
          {input.text || pasting ? (
            <label className="field">
              {input.text ? "Revisa el texto antes de guardar" : "Pega aquí el texto"}
              <textarea
                className="input min-h-60"
                value={input.text}
                onChange={(event) => input.editText(event.target.value)}
                spellCheck={false}
              />
            </label>
          ) : (
            <button type="button" className="btn-quiet justify-self-start" onClick={() => setPasting(true)}>Prefiero pegar el texto</button>
          )}
          {input.text.trim() && (
            <button
              type="button"
              className="btn btn-primary justify-self-start"
              disabled={input.blocked || Boolean(input.importing)}
              onClick={() => void store()}
            >
              Guardar CV
            </button>
          )}
        </div>
      )}
      {failed && (
        <FormMessage ok={false}>
          Este navegador no permite guardarlo. Comprueba que no estés en modo privado.
        </FormMessage>
      )}
    </section>
  );
}

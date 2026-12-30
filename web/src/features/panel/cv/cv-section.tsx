"use client";

import { useEffect, useState } from "react";

import { acceptAttribute } from "@/features/ats/cv-import/index";
import { useCvInput } from "@/features/ats/presentation/use-cv-input";

import { FormMessage } from "../form-controls";
import { loadCv, removeCv, saveCv, type StoredCv } from "./cv-store";

const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "long" });
const ignoreChange = () => undefined;

export function CvSection({ userId }: { userId: string }) {
  const input = useCvInput(ignoreChange);
  // undefined mientras se lee el almacenamiento del navegador.
  const [stored, setStored] = useState<StoredCv | null | undefined>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void loadCv(userId).then(setStored);
  }, [userId]);

  async function store() {
    const cv: StoredCv = {
      text: input.text.trim(),
      fileName: input.fileName ?? null,
      savedAt: new Date().toISOString(),
    };
    try {
      await saveCv(userId, cv);
      setStored(cv);
      setFailed(false);
      input.clear();
    } catch {
      setFailed(true);
    }
  }

  return (
    <section className="card grid gap-5" aria-labelledby="cv-heading">
      <div>
        <h2 id="cv-heading" className="heading">Tu CV</h2>
        <p className="note mt-1">
          Se guarda solo en este navegador y no se envía a Job Radar. En otro dispositivo tendrás
          que añadirlo una vez.
        </p>
      </div>

      {stored && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 text-sm">
            <strong className="block break-words">{stored.fileName ?? "CV pegado como texto"}</strong>
            <span className="text-muted">Guardado el {dateFormat.format(new Date(stored.savedAt))}</span>
          </p>
          <button
            type="button"
            className="btn-quiet"
            onClick={() => void removeCv(userId).then(() => setStored(null), () => setFailed(true))}
          >
            Quitar de este navegador
          </button>
        </div>
      )}

      {stored !== undefined && (
        <div className="grid gap-4">
          <label className="btn relative justify-self-start focus-within:outline-2 focus-within:outline-offset-2">
            {stored ? "Elegir otro archivo" : "Elegir PDF, DOCX o TXT"}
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
          <label className="field">
            {input.text ? "Revisa el texto antes de guardar" : stored ? "O pega un texto nuevo" : "O pega aquí el texto"}
            <textarea
              className={`input ${input.text ? "min-h-60" : "min-h-24"}`}
              value={input.text}
              onChange={(event) => input.editText(event.target.value)}
              spellCheck={false}
            />
          </label>
          {input.text.trim() && (
            <button
              type="button"
              className="btn btn-primary justify-self-start"
              disabled={input.blocked || Boolean(input.importing)}
              onClick={() => void store()}
            >
              Guardar en este navegador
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

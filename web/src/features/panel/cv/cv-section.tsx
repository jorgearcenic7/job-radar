"use client";

import { useState } from "react";

import { acceptAttribute } from "@/features/ats/cv-import/index";
import { useCvInput } from "@/features/ats/presentation/use-cv-input";

import { FormMessage } from "../form-controls";
import { SettingsHeader } from "../setting";
import { removeCv, saveCv, type StoredCv } from "./cv-store";

const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "long" });
const ignoreChange = () => undefined;

export function CvSection({ userId, stored, onChange }: { userId: string; stored: StoredCv | null | undefined; onChange: (cv: StoredCv | null) => void }) {
  const input = useCvInput(ignoreChange);
  const [pasting, setPasting] = useState(false);
  const [failed, setFailed] = useState(false);

  async function store() {
    const cv: StoredCv = {
      text: input.text.trim(),
      fileName: input.fileName ?? null,
      savedAt: new Date().toISOString(),
    };
    try {
      await saveCv(userId, cv);
      onChange(cv);
      setFailed(false);
      input.clear();
      setPasting(false);
    } catch {
      setFailed(true);
    }
  }

  return (
    <section className="card grid gap-5">
      <SettingsHeader title="CV">
        Sirve para calcular cuánto encajas con cada oferta. Se queda en este navegador: no se envía a
        Job Radar, y en otro dispositivo tendrás que añadirlo también.
      </SettingsHeader>

      {stored && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-3">
          <p className="min-w-0 text-sm">
            <strong className="block break-words">{stored.fileName ?? "CV pegado como texto"}</strong>
            <span className="text-muted">Guardado el {dateFormat.format(new Date(stored.savedAt))}</span>
          </p>
          <button
            type="button"
            className="btn-quiet"
            onClick={() => void removeCv(userId).then(() => onChange(null), () => setFailed(true))}
          >
            Quitar
          </button>
        </div>
      )}

      {stored !== undefined && (
        <div className="grid gap-4">
          <label className="dropzone">
            <strong>{stored ? "Cambiar por otro archivo" : "Elige tu CV o arrástralo aquí"}</strong>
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

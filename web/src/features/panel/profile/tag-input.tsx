"use client";

import { useId, useState } from "react";

const split = (text: string) => text.split(/[\n,;]/).map((tag) => tag.trim()).filter(Boolean);

/** Lista de textos cortos: se escriben y se añaden con Intro, coma o al salir. */
export function TagInput({ label, name, initial, placeholder }: { label: string; name: string; initial: readonly string[]; placeholder: string }) {
  const id = useId();
  const [tags, setTags] = useState(initial);
  const [draft, setDraft] = useState("");

  function add(text: string) {
    const known = new Set(tags.map((tag) => tag.toLowerCase()));
    setTags([...tags, ...split(text).filter((tag) => !known.has(tag.toLowerCase()))]);
    setDraft("");
  }

  return (
    <div className="tag-input" onClick={() => document.getElementById(id)?.focus()}>
      {/* Lo que quede a medio escribir también se guarda. */}
      <input type="hidden" name={name} value={[...tags, ...split(draft)].join("\n")} />
      {tags.map((tag) => (
        <span key={tag} className="tag-item">
          {tag}
          <button type="button" aria-label={`Quitar ${tag}`} onClick={() => setTags(tags.filter((other) => other !== tag))}>×</button>
        </span>
      ))}
      <input
        id={id}
        aria-label={label}
        value={draft}
        placeholder={tags.length === 0 ? placeholder : "Añadir otro"}
        autoComplete="off"
        enterKeyHint="done"
        onChange={(event) => (/[,;]$/.test(event.target.value) ? add(event.target.value) : setDraft(event.target.value))}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            add(draft);
          } else if (event.key === "Backspace" && !draft) {
            setTags(tags.slice(0, -1));
          }
        }}
        onPaste={(event) => {
          const text = event.clipboardData.getData("text");
          if (!/[\n,;]/.test(text)) return;
          event.preventDefault();
          add(text);
        }}
        onBlur={() => draft && add(draft)}
      />
    </div>
  );
}

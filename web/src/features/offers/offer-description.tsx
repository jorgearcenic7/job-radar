import { describeBlocks } from "./description";

export function OfferDescription({ text }: { text: string }) {
  return (
    <div className="grid max-w-[70ch] gap-3 text-[15px] leading-7 text-slate-700">
      {describeBlocks(text).map((block, index) =>
        block.kind === "list" ? (
          <ul key={index} className="grid list-disc gap-1.5 pl-5 marker:text-slate-400">
            {block.items.map((item, position) => <li key={position}>{item}</li>)}
          </ul>
        ) : block.kind === "heading" ? (
          <h3 key={index} className="mt-3 font-semibold text-ink">{block.text}</h3>
        ) : (
          <p key={index} className="break-words">{block.text}</p>
        ),
      )}
    </div>
  );
}

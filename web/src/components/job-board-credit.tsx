import { jobBoardOf } from "@/lib/job-boards";

export function JobBoardCredit({ source }: { source: string }) {
  const board = jobBoardOf(source);
  if (!board) return null;

  return (
    <a href={board.url} target="_blank" rel="noopener noreferrer" className="text-xs text-slate-500 underline-offset-2 hover:underline">
      vía {board.name}
    </a>
  );
}

"use client";

import { useActionState } from "react";

import { trackOffer } from "../applications/actions";
import { STATUSES, type Status } from "../applications/application";
import { FormMessage } from "../form-controls";

export function TrackButtons({ source, job, status }: { source: string; job: string; status: Status | null }) {
  const [state, action, pending] = useActionState(trackOffer, null);
  const canApply = status === null || status === "saved";

  return (
    <form action={action} className="flex shrink-0 flex-wrap items-center gap-3">
      <input type="hidden" name="source" value={source} />
      <input type="hidden" name="job" value={job} />
      {status && <span className="openings-badge">{STATUSES[status]}</span>}
      {status === null && (
        <button className="ats-quiet-button" name="status" value="saved" disabled={pending}>Guardar</button>
      )}
      {canApply && (
        <button className="primary-button min-h-11" name="status" value="applied" disabled={pending}>
          Ya la he presentado
        </button>
      )}
      {state && !state.ok && <FormMessage ok={false}>{state.message}</FormMessage>}
    </form>
  );
}

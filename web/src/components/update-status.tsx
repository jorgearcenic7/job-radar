// La ingesta es diaria y GitHub puede retrasarla: más de dos días sin datos
// indica que está parada.
const UPDATE_OVERDUE_HOURS = 48;

function formatElapsed(seconds: number): string {
  const format = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
  const hours = Math.floor(seconds / 3600);

  if (hours < 1) {
    return format.format(-Math.max(1, Math.floor(seconds / 60)), "minute");
  }
  if (hours < 48) {
    return format.format(-hours, "hour");
  }
  return format.format(-Math.floor(hours / 24), "day");
}

export function UpdateStatus({ secondsSinceUpdate }: { secondsSinceUpdate: number | null }) {
  const overdue = secondsSinceUpdate === null || secondsSinceUpdate > UPDATE_OVERDUE_HOURS * 3600;

  return (
    <p className={overdue ? "font-medium text-amber-800" : undefined}>
      {secondsSinceUpdate === null
        ? "Sin datos de actualización"
        : `Actualizado ${formatElapsed(secondsSinceUpdate)}`}
    </p>
  );
}

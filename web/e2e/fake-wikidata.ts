import { createServer } from "node:http";

/** Respuestas de Wikidata para una empresa inventada: las pruebas no salen a Internet. */
const text = (value: string) => ({ value });
const claim = (value: unknown) => ({ rank: "normal", mainsnak: { datavalue: { value } } });

const ENTITIES: Record<string, object> = {
  Q1: {
    id: "Q1",
    labels: { es: text("Faro Pagos") },
    descriptions: { es: text("empresa española de pagos en línea") },
    claims: {
      P856: [claim("https://www.faropagos.example")],
      P571: [claim({ time: "+2014-00-00T00:00:00Z" })],
      P159: [claim({ id: "Q2" })],
      P1128: [
        {
          ...claim({ amount: "+340" }),
          qualifiers: { P585: [{ datavalue: { value: { time: "+2025-00-00T00:00:00Z" } } }] },
        },
      ],
    },
  },
  Q2: { id: "Q2", labels: { es: text("Madrid") } },
};

createServer((request, response) => {
  const params = new URL(request.url ?? "/", "http://localhost").searchParams;
  const body = params.get("action") === "wbsearchentities"
    ? { search: params.get("search") === "Faro Pagos" ? [{ id: "Q1" }] : [] }
    : { entities: Object.fromEntries((params.get("ids") ?? "").split("|").map((id) => [id, ENTITIES[id]])) };
  response.setHeader("Content-Type", "application/json");
  response.end(JSON.stringify(body));
}).listen(Number(process.env.PORT));

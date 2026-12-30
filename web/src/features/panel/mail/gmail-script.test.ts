import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";

import { parseAlerts } from "../alerts/alert-offer.ts";
import { gmailScript } from "./gmail-script.ts";

const NEWS = {
  hasta: "2026-12-28T09:30:00.000Z",
  correo: { subject: "Oferta nueva", text: "texto", html: "<p>texto</p>" },
};

/** Ejecuta el script con los servicios de Google simulados. */
function run(entry: string, { news = NEWS, sendFails = false } = {}) {
  const requests: { url: string; options: { method?: string; payload?: string } }[] = [];
  const sent: string[][] = [];
  const saved = new Map<string, string>();
  const date = new Date();
  const message = {
    getDate: () => date,
    getId: () => "m1",
    getFrom: () => '"Faro Pagos" <jobs@faro.example>',
    getSubject: () => "Your application",
    getPlainBody: () => "x".repeat(5000),
  };
  const alert = {
    getDate: () => date,
    getPlainBody: () =>
      "Hola, Marta:\nData Engineer\nFaro\nMadrid\nVer anuncio: https://www.linkedin.com/comm/jobs/view/101/?otpToken=SECRETO\n" +
      "-".repeat(57) +
      "\nAI Engineer\nLince\nEspaña\nMás: https://www.linkedin.com/x?otpToken=SECRETO\nVer anuncio: https://www.linkedin.com/comm/jobs/view/102/?otpToken=SECRETO\n" +
      "-".repeat(57) +
      "\nVer todos: https://www.linkedin.com/comm/jobs/search-results/?otpToken=SECRETO",
  };
  const context = vm.createContext({
    GmailApp: {
      search: (query: string) => [query.startsWith("from:jobalerts") ? alert : message],
      getMessagesForThreads: (threads: object[]) => threads.map((thread) => [thread]),
      sendEmail: (...mail: string[]) => {
        if (sendFails) throw new Error("cuota");
        sent.push(mail);
      },
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (key: string) => saved.get(key) ?? null,
        setProperty: (key: string, value: string) => saved.set(key, value),
      }),
    },
    Session: { getEffectiveUser: () => ({ getEmail: () => "yo@example.com" }) },
    UrlFetchApp: {
      fetch: (url: string, options: object) => {
        requests.push({ url, options });
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify(news) };
      },
    },
  });
  vm.runInContext(gmailScript({ endpoint: "https://radar.example/panel/correo", token: "t" }), context);
  let error: unknown;
  try {
    vm.runInContext(`${entry}()`, context);
  } catch (caught) {
    error = caught;
  }
  return { requests, sent, saved, error };
}

test("envía el principio de los correos y el aviso solo a su dueño", () => {
  const { requests, sent, saved } = run("revisar");
  assert.equal(requests[0].options.method, "post");
  const [mail] = JSON.parse(requests[0].options.payload ?? "").messages;
  assert.equal(mail.fromName, "Faro Pagos");
  assert.equal(mail.body.length, 3000);

  assert.match(requests[2].url, /\/panel\/correo\/novedades\?desde=20/);
  assert.equal(requests[2].options.method, undefined);
  assert.deepEqual(sent.map(([to, subject]) => [to, subject]), [["yo@example.com", "Oferta nueva"]]);
  assert.equal(saved.get("avisado"), NEWS.hasta);
});

test("de las alertas de LinkedIn no salen los enlaces con clave", () => {
  const { requests } = run("revisar");
  assert.match(requests[1].url, /\/panel\/correo\/alertas$/);
  const payload = requests[1].options.payload ?? "";
  assert.doesNotMatch(payload, /SECRETO|https/);
  const offers = parseAlerts(JSON.parse(payload));
  assert.deepEqual(offers?.map(({ id, title, company }) => [id, title, company]), [
    ["101", "Data Engineer", "Faro"],
    ["102", "AI Engineer", "Lince"],
  ]);
});

test("si el aviso no sale, se repetirá", () => {
  const { saved, error } = run("avisar", { sendFails: true });
  assert.ok(error);
  assert.equal(saved.size, 0);
});

test("sin novedades no escribe", () => {
  const { sent, saved } = run("avisar", { news: { ...NEWS, correo: null as never } });
  assert.equal(sent.length, 0);
  assert.equal(saved.get("avisado"), NEWS.hasta);
});

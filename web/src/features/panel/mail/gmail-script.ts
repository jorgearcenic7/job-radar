/** Código para Google Apps Script, con la dirección y el token de la persona. */
export function gmailScript({ endpoint, token }: { endpoint: string; token: string }): string {
  return `// Job Radar: avisa a tu panel de las novedades de tus candidaturas.
// Solo lee correos; no envía, borra ni modifica ninguno.
const ENDPOINT = ${JSON.stringify(endpoint)};
const TOKEN = ${JSON.stringify(token)};
const QUERY =
  "-from:me -from:onboarding@resend.dev " +
  "(application OR applying OR applied OR candidatura OR solicitud OR interview OR entrevista)";

// Ejecuta esta función una sola vez: importa 120 días y programa la revisión.
function activar() {
  ScriptApp.getProjectTriggers().forEach((trigger) => ScriptApp.deleteTrigger(trigger));
  enviar(120);
  ScriptApp.newTrigger("revisar").timeBased().everyHours(1).create();
}

function revisar() {
  enviar(3);
}

function enviar(days) {
  const since = Date.now() - days * 24 * 60 * 60 * 1000;
  const messages = [];
  for (let start = 0; ; start += 100) {
    const threads = GmailApp.search(QUERY + " newer_than:" + days + "d", start, 100);
    GmailApp.getMessagesForThreads(threads).forEach((thread) =>
      thread.forEach((message) => {
        if (message.getDate().getTime() < since) return;
        messages.push({
          id: message.getId(),
          date: message.getDate().toISOString(),
          fromName: message.getFrom().replace(/<.*>/, "").replace(/"/g, "").trim(),
          subject: message.getSubject(),
          body: message.getPlainBody().slice(0, 3000),
        });
      }),
    );
    if (threads.length < 100) break;
  }
  messages.sort((a, b) => a.date.localeCompare(b.date));

  for (let start = 0; start < messages.length; start += 40) {
    const response = UrlFetchApp.fetch(ENDPOINT, {
      method: "post",
      contentType: "application/json",
      headers: { Authorization: "Bearer " + TOKEN },
      payload: JSON.stringify({ messages: messages.slice(start, start + 40) }),
      muteHttpExceptions: true,
    });
    if (response.getResponseCode() !== 200) {
      throw new Error("Job Radar respondió " + response.getResponseCode());
    }
  }
}
`;
}

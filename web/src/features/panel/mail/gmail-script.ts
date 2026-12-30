/** Código para Google Apps Script, con la dirección y el token de la persona. */
export function gmailScript({ endpoint, token }: { endpoint: string; token: string }): string {
  return `// Job Radar: sigue tus candidaturas y te avisa de ofertas nuevas.
// Lee correos sin borrarlos ni modificarlos, y solo te escribe a ti.
const ENDPOINT = ${JSON.stringify(endpoint)};
const TOKEN = ${JSON.stringify(token)};
const QUERY =
  "-from:me -from:onboarding@resend.dev -from:jobalerts-noreply@linkedin.com " +
  "(application OR applying OR applied OR candidatura OR solicitud OR interview OR entrevista)";

// Pon false si no quieres recibir un correo cuando haya ofertas nuevas.
const AVISAR = true;

// Ejecuta esta función una sola vez: importa 120 días y programa la revisión.
function activar() {
  ScriptApp.getProjectTriggers().forEach((trigger) => ScriptApp.deleteTrigger(trigger));
  enviar(120);
  alertas(14);
  ScriptApp.newTrigger("revisar").timeBased().everyHours(1).create();
}

function revisar() {
  enviar(3);
  alertas(3);
  if (AVISAR) avisar();
}

function avisar() {
  const saved = PropertiesService.getScriptProperties();
  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  const since = saved.getProperty("avisado") || threeDaysAgo;
  const response = pedir("/novedades?desde=" + encodeURIComponent(since), {});
  const news = JSON.parse(response.getContentText());
  if (news.correo) {
    GmailApp.sendEmail(Session.getEffectiveUser().getEmail(), news.correo.subject, news.correo.text, {
      htmlBody: news.correo.html,
      name: "Job Radar",
    });
  }
  saved.setProperty("avisado", news.hasta);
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
    pedir("", {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify({ messages: messages.slice(start, start + 40) }),
    });
  }
}

// Los enlaces de LinkedIn abren tu sesión: solo se envía el número de la oferta.
function alertas(days) {
  const offers = [];
  const threads = GmailApp.search("from:jobalerts-noreply@linkedin.com newer_than:" + days + "d", 0, 100);
  GmailApp.getMessagesForThreads(threads).forEach((thread) =>
    thread.forEach((message) =>
      message.getPlainBody().split(/-{20,}/).forEach((block) => {
        const offer = /^([^]*?)https:\\S*\\/jobs\\/view\\/(\\d+)/.exec(block);
        if (!offer) return;
        offers.push({
          id: offer[2],
          date: message.getDate().toISOString(),
          text: offer[1].replace(/https?:\\S+/g, "").slice(0, 800),
        });
      }),
    ),
  );
  for (let start = 0; start < offers.length; start += 100) {
    pedir("/alertas", {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify({ offers: offers.slice(start, start + 100) }),
    });
  }
}

function pedir(path, options) {
  const response = UrlFetchApp.fetch(ENDPOINT + path, {
    headers: { Authorization: "Bearer " + TOKEN },
    muteHttpExceptions: true,
    ...options,
  });
  if (response.getResponseCode() !== 200) {
    throw new Error("Job Radar respondió " + response.getResponseCode());
  }
  return response;
}
`;
}

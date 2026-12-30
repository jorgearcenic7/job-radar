import assert from "node:assert/strict";
import { test } from "node:test";

import { readMail, type Mail, type MailReading } from "./classify.ts";

// Textos con la forma de los correos reales de varios ATS; empresas inventadas.
const mail = (subject: string, body: string, fromName = "Faro Labs Hiring Team"): Mail => ({
  subject,
  fromName,
  body,
});
const cases: [string, Mail, MailReading | null][] = [
  [
    "acuse de recibo",
    mail("Thanks for applying to Faro Labs!", "Hi Ana,\n\nThank you for applying for the AI Engineer role at Faro Labs. We will review your application. If you are shortlisted, we would like to invite you to an interview."),
    { status: "applied", company: "Faro Labs", title: "AI Engineer" },
  ],
  [
    "acuse de una plataforma que envía por la empresa",
    mail("Thanks for applying to Costa Verde", "Costa Verde\nYour application for the Junior Backend Engineer, Platform job was submitted successfully.", "Workable"),
    { status: "applied", company: "Costa Verde", title: "Junior Backend Engineer, Platform" },
  ],
  [
    "rechazo con otras personas candidatas",
    mail("Thank you for your interest in Faro", "Thank you for your interest in the Software Engineer, Agent role at Faro. We’ve reviewed your application, and after careful consideration, we’ve decided to move forward with other candidates at this time.", "Faro Recruiting"),
    { status: "rejected", company: "Faro", title: "Software Engineer, Agent" },
  ],
  [
    "rechazo con contracción",
    mail("Application update", "Thank you for applying for the AI Engineer role at Faro Labs. After reviewing your application we've determined that there isn't an ideal fit."),
    { status: "rejected", company: "Faro Labs", title: "AI Engineer" },
  ],
  [
    "rechazo que no nombra la empresa en el texto",
    mail("An update on your application", "Thank you again for your interest in the Data Engineer position. After reviewing your application, we've decided not to move ahead with your candidacy.", "Orbital Hiring Team"),
    { status: "rejected", company: "Orbital", title: "Data Engineer" },
  ],
  [
    "rechazo sin puesto adecuado",
    mail("Your application for Data Engineer II at Orbital", "We have reviewed your background and find that we do not have an appropriate position for you at this time."),
    { status: "rejected", company: "Orbital", title: "Data Engineer II" },
  ],
  [
    "rechazo en español",
    mail("Tu candidatura en Orbital", "Gracias por tu solicitud para el puesto de Analista de datos (ID: 12). Lamentamos informarte de que no vamos a continuar con tu candidatura.", ""),
    { status: "rejected", company: "Orbital", title: "Analista de datos" },
  ],
  [
    "invitación a una entrevista",
    mail("Invitation for an Interview @ Orbital - Data Engineer Position", "Thank you for applying to the Data Engineer position @ Orbital. We would like to schedule a call with you.", "Sam Ejemplo"),
    { status: "interview", company: "Orbital", title: "Data Engineer" },
  ],
  [
    "novedad que las reglas no entienden",
    mail("Application status update", "Your application at Faro Labs has moved to the assessment stage."),
    { status: "unclear", company: "Faro Labs", title: "" },
  ],
  ["un pedido no es una candidatura", mail("Solicitud de entrega en punto de recogida", "Me gustaría cambiar la entrega de mi pedido."), null],
  ["otra clase de aplicación", mail("A third-party OAuth application has been added", "A third-party OAuth application was recently authorized to access your account."), null],
  ["una newsletter", mail("Make your experience work harder", "Hacks for stronger resumes and clearer interview answers."), null],
];

for (const [name, input, expected] of cases) {
  test(name, () => assert.deepEqual(readMail(input), expected));
}

test("un condicional no anuncia un rechazo", () => {
  const reading = readMail(
    mail("We received your application", "We have received your application. If you are not selected for this position, keep an eye on our jobs page."),
  );
  assert.equal(reading?.status, "applied");
});

test("encuentra el puesto aunque la frase lleve otro artículo antes", () => {
  for (const body of [
    "We would like to invite you to an interview for the Data Engineer position.",
    "We are delighted to offer you the position of Data Engineer.",
  ]) {
    assert.equal(
      readMail({ subject: "Your application to Faro Labs", fromName: "Faro Labs", body })?.title,
      "Data Engineer",
    );
  }
});

test("una prueba técnica o una oferta se deja a la persona", () => {
  for (const body of [
    "Please complete the following coding challenge within 5 days.",
    "Te enviamos la prueba técnica para el puesto de Data Engineer.",
    "We are delighted to offer you the position of Data Engineer.",
  ]) {
    assert.equal(readMail({ subject: "Hola", fromName: "Faro Labs", body })?.status, "unclear");
  }
});

test("una prueba mencionada como posibilidad no es una novedad", () => {
  const reading = readMail({
    subject: "Thank you for applying to Faro Labs",
    fromName: "Faro Labs",
    body: "Thank you for applying. If we move forward, there may be a technical test.",
  });
  assert.equal(reading?.status, "applied");
});

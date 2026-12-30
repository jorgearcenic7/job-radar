/*
Lee un correo de un proceso de selección y dice qué pasó, con qué empresa y qué
puesto. Son reglas explícitas y no un modelo: un error aquí cambia el estado de
una candidatura, así que ante la duda devuelve null o deja el dato vacío.
*/
export type MailStatus =
  | "applied"
  | "interview"
  | "rejected"
  /** Habla de una candidatura, pero las reglas no saben qué dice. */
  | "unclear";

export type Mail = {
  subject: string;
  fromName: string;
  /** Principio del mensaje en texto plano. */
  body: string;
};

export type MailReading = { status: MailStatus; company: string; title: string };

const plain = (text: string) => text.replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
const sentences = (text: string) => plain(text).split(/(?<=[.!?])\s+/);

// "Si no eres seleccionado…" o "you may be invited" no son una noticia.
const CONDITIONAL =
  /\b(?:if|should you|may|might|whether|in case|once|si|cuando|podr[íi]a|en caso)\b/i;

const REJECTED = [
  /(?:\bnot|n't) (?:be )?(?:to )?(?:mov(?:e|ing)|proceed(?:ing)?|progress(?:ing)?|tak(?:e|ing)|advanc(?:e|ing))\b.*\b(?:forward|further|application|process|with)\b/i,
  /\b(?:decided|chosen|opted)\b.*\b(?:other|another) (?:candidates?|applicants?)\b/i,
  /\b(?:other|another) (?:candidates?|applicants?)\b.*\b(?:whose|who|more closely|better|closer)\b/i,
  /\b(?:decided|chosen) not to\b/i,
  /(?:\bnot|n't)(?: been| be)? (?:selected|successful|shortlisted)\b/i,
  /(?:\bnot|n't) (?:an?|the|quite)? ?(?:ideal |right |good |strong )?(?:fit|match)\b/i,
  /\b(?:regret|sorry) to (?:inform|let you know|tell)\b/i,
  /\b(?:do not|don't) have an? (?:\w+ )?(?:position|role|opening) for you\b/i,
  /\b(?:position|role|vacancy) (?:has been|is now|was) (?:filled|closed)\b/i,
  /\b(?:lamentamos|sentimos) (?:informar|comunicar|decir)/i,
  /\bno (?:vamos a|podemos|hemos podido|podremos) (?:continuar|avanzar|seguir)/i,
  /\bhemos decidido (?:no |continuar con otr|avanzar con otr|seguir con otr)/i,
  /\bno has? sido (?:seleccionad|elegid)/i,
];

const INTERVIEW = [
  /\b(?:would|'d) (?:like|love) to (?:invite|schedule|set up|arrange|speak|talk|chat|meet)\b/i,
  /\b(?:invitation (?:for|to) an?|invitaci[óo]n a (?:una|la)) (?:interview|entrevista)\b/i,
  /\b(?:pleased|happy|excited|delighted) to invite you\b/i,
  /\binvit(?:e|ing) you to (?:an?|the|our|your)?\b.*\b(?:interview|call|chat|conversation)\b/i,
  /\b(?:schedule|book|confirm) (?:your|an?|the) (?:\w+ ){0,2}(?:interview|call)\b/i,
  /\byour interview (?:is|has been) (?:scheduled|confirmed)\b/i,
  /\b(?:nos gustar[íi]a|queremos) (?:invitarte|agendar|concertar|hablar contigo|conocerte)/i,
  /\b(?:agendar|concertar|confirmar) (?:una|la|tu) (?:entrevista|llamada)/i,
];

/** Buenas noticias que no son una entrevista: qué estado les toca lo decide la persona. */
const PROGRESS = [
  /\b(?:technical|coding|take-?home|online) (?:assessment|challenge|test|assignment|exercise)\b/i,
  /\b(?:prueba|reto|ejercicio) (?:t[ée]cnic[oa]|de programaci[óo]n)\b/i,
  /\b(?:pleased|happy|excited|delighted|like) to (?:offer you|extend an offer)\b/i,
  /\b(?:ofrecerte|ofrecerle) (?:el puesto|la posici[óo]n|unirte)\b/i,
];

const APPLIED = [
  /\b(?:thanks|thank you)(?: very much| so much| again)? for (?:applying|submitting|your application|sending)\b/i,
  /\b(?:received|receipt of|got) your (?:\w+ (?:and )?)?application\b/i,
  /\byour (?:interest and )?application (?:has been|was|for [^.]{1,120}? was) (?:received|submitted)\b/i,
  /\breceived your (?:interest|cv|resume)\b/i,
  /\bgracias por (?:tu|su) (?:candidatura|solicitud|inscripci[óo]n)\b/i,
  /\bhemos recibido (?:tu|su) (?:candidatura|solicitud|cv)\b/i,
];

const UPDATE_SUBJECT =
  /\b(?:updates?|status|regarding|next steps?|estado|novedades|actualizaci[óo]n|siguientes pasos)\b/i;
const APPLICATION =
  /\b(?:your (?:\w+ )?application|tu candidatura|su candidatura|su solicitud para el puesto|tu solicitud para el puesto)\b/i;

const states = (patterns: RegExp[], text: string) =>
  sentences(text).some(
    (sentence) =>
      !CONDITIONAL.test(sentence) && patterns.some((pattern) => pattern.test(sentence)),
  );

function statusOf({ subject, body }: Mail): MailStatus | null {
  const text = `${subject}. ${body}`;
  if (states(REJECTED, text)) return "rejected";
  if (states(INTERVIEW, text)) return "interview";
  if (states(PROGRESS, text)) return "unclear";
  const applied = states(APPLIED, text);
  // "Novedades de tu candidatura" no es un acuse, aunque también dé las gracias.
  if (UPDATE_SUBJECT.test(subject) && (applied || APPLICATION.test(text))) return "unclear";
  return applied ? "applied" : null;
}

const HIRING_WORDS =
  /\b(?:hiring|recruiting|recruitment|recruiter|talent|acquisition|people|careers?|jobs?|hr|team|no-?reply|candidates?)\b/gi;
// Plataformas que envían en nombre de la empresa: su nombre no es la empresa.
const PLATFORMS = /^(?:workable|greenhouse|ashby|lever|factorial|teamtailor|workday|jobvite|smartrecruiters|linkedin|infojobs)$/i;

// Un punto solo forma parte del nombre si le sigue una letra («Acme.io»).
const WORD = String.raw`[\p{Lu}\p{N}](?:[\p{L}\p{N}&'+-]|\.(?=\p{L}))*`;
const NAME = String.raw`${WORD}(?: (?:&|${WORD})){0,3}`;
const COMPANY = [
  new RegExp(String.raw`(?:applying|apply|application|applied) (?:to|at|with) (${NAME})`, "u"),
  new RegExp(String.raw`(?:role|position|job|opening|internship)(?: here)? (?:at|with|@) (${NAME})`, "u"),
  new RegExp(String.raw`[Aa]pplication for [^.]{3,120} at (${NAME})`, "u"),
  new RegExp(String.raw`role in (${NAME})`, "u"),
  // «interest in Data Engineer role» nombra el puesto, no la empresa.
  new RegExp(String.raw`(?:interest in(?: joining)?|joining) (${NAME})(?! (?:role|position|\())`, "u"),
  new RegExp(String.raw`(?:candidatura|solicitud|proceso)[^.]{0,80}? en (${NAME})`, "u"),
];

const tidy = (text: string) =>
  text.replace(/^[\s"“'«:–-]+|[\s"”'»:,.!–-]+$/g, "").replace(/['’]s$/, "");

function companyOf({ subject, fromName, body }: Mail): string {
  for (const text of [plain(subject), plain(body).slice(0, 600)]) {
    for (const pattern of COMPANY) {
      const match = pattern.exec(text);
      if (match) return tidy(match[1]);
    }
  }
  const name = tidy(plain(fromName).replace(HIRING_WORDS, " ").replace(/\s+/g, " "));
  return PLATFORMS.test(name) || name.includes("@") ? "" : name;
}

// El artículo más cercano al puesto: en «invite you to an interview for the Data
// Engineer role» hay dos y solo el segundo lo introduce.
const NEAREST = String.raw`(?:(?!\b(?:for|to|in) (?:the|our|an?|this)\b).){3,120}?`;
const TITLE = [
  /\bapplication to be an? (.{3,120}?) (?:at|with)\b/i,
  new RegExp(
    String.raw`\b(?:for|to|in) (?:the|our|an?|this) (${NEAREST}) (?:role|position|job|opening|vacancy)\b`,
    "i",
  ),
  /\b(?:for|you) the (?:position|role) (?:of )?(.{3,120}?)(?: (?:at|with|in)\b|[.!,])/i,
  /\bapplication (?:for|to)(?: the)? (.{3,120}?) (?:at|with)\b/i,
  /\bapplication for (.{3,120}?)$/i,
  /\bpuesto de (.{3,120}?)(?: en\b| \(|[.!,])/i,
];

function titleOf({ subject, body }: Mail): string {
  for (const text of [plain(body).slice(0, 800), plain(subject)]) {
    for (const pattern of TITLE) {
      const match = pattern.exec(text);
      if (match) return tidy(match[1]);
    }
  }
  return "";
}

export function readMail(mail: Mail): MailReading | null {
  const status = statusOf(mail);
  return status && { status, company: companyOf(mail), title: titleOf(mail) };
}

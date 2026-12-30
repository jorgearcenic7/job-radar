"use client";

import { useEffect, useRef, useState } from "react";
import type {
  AnalysisResult,
  CvSectionKind,
  EvidenceRole,
  Importance,
  RequirementAssessment,
  RequirementStatus,
} from "../cv-match/domain/types.ts";
import type { AttributedSuggestion, HybridReview } from "../review/index.ts";
import { reviewerMessage } from "./use-ats-review";

const states: Record<RequirementStatus, { label: string; tone: string }> = {
  supported: { label: "Acreditado", tone: "green" },
  mentioned: { label: "Requiere evidencia", tone: "amber" },
  missing: { label: "Faltante", tone: "red" },
  "not-evaluable": { label: "Por revisar", tone: "slate" },
};

const importanceLabels: Record<Importance, string> = {
  required: "Obligatorio",
  preferred: "Deseable",
  unclassified: "Prioridad sin indicar",
  ambiguous: "Prioridad ambigua",
};

const evidenceLabels: Record<EvidenceRole, string> = {
  support: "Evidencia",
  mention: "Mención",
  hedged: "Evidencia indirecta",
  learning: "En aprendizaje",
  negation: "Experiencia negada",
};

const sectionLabels: Record<CvSectionKind, string> = {
  header: "Encabezado",
  profile: "Perfil",
  experience: "Experiencia",
  education: "Formación",
  skills: "Habilidades",
  languages: "Idiomas",
  projects: "Proyectos",
  certifications: "Certificaciones",
  other: "Otra sección",
};

function RequirementRow({ item, suggestions }: {
  item: RequirementAssessment;
  suggestions: AttributedSuggestion[];
}) {
  const { requirement, status, reason, evidence, partial, contribution } = item;
  const { label, tone } = states[status];
  return (
    <details className="ats-requirement">
      <summary>
        <span className="min-w-0">
          <span className="ats-requirement-title">{requirement.label}</span>
          <span className="ats-requirement-meta">
            {importanceLabels[requirement.importance]}
            {suggestions.length > 0 && `, ${suggestions.length} ${suggestions.length === 1 ? "sugerencia" : "sugerencias"}`}
          </span>
        </span>
        <span className="flex items-center gap-2">
          <span className={`ats-badge ats-badge-${tone}`}>{label}</span>
          <span className="ats-chevron" aria-hidden="true" />
        </span>
      </summary>
      <div className="ats-requirement-body">
        <p>{reason}</p>
        {partial && (
          <p className="notice-warn"><strong>Indicado en el CV:</strong> {partial.achieved}. <strong>Solicitado:</strong> {partial.required}</p>
        )}
        {contribution && <p className="text-xs text-slate-600">{contribution.points} de {contribution.weight} puntos</p>}
        {evidence.length > 0 && (
          <ul className="ats-quotes" aria-label="Evidencias del CV">
            {evidence.map((entry, index) => (
              <li key={index}>
                <p className="ats-quote-label">{evidenceLabels[entry.role]}, {sectionLabels[entry.section]}</p>
                <blockquote>{entry.text}</blockquote>
              </li>
            ))}
          </ul>
        )}
        {suggestions.length > 0 && (
          <ul className="ats-quotes ats-suggestions" aria-label="Sugerencias de revisión">
            {suggestions.map((entry) => (
              <li key={`${entry.reviewerId}:${entry.quote}`}>
                <p className="ats-quote-label">
                  {entry.kind === "generative" ? "IA de Ollama, por verificar" : "Sugerencia de IA, por verificar"}
                  {entry.section && `, ${sectionLabels[entry.section]}`}
                </p>
                <blockquote>{entry.quote}</blockquote>
                {entry.rationale && <p className="mt-2">{entry.rationale}</p>}
              </li>
            ))}
          </ul>
        )}
        {requirement.sources.length > 0 && (
          <div className="ats-source-lines">
            <p className="ats-quote-label">En la oferta</p>
            {requirement.sources.map((line, index) => <p key={index}>{line}</p>)}
          </div>
        )}
      </div>
    </details>
  );
}

type Filter = "all" | RequirementStatus;
const filters: Filter[] = ["all", "missing", "mentioned", "supported", "not-evaluable"];

function AnalysisReport({ analysis, review, offerHadNavigation }: {
  analysis: AnalysisResult;
  review?: HybridReview;
  offerHadNavigation: boolean;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const { coverage, requirements, recommendations } = analysis;
  const visible = filter === "all" ? requirements : requirements.filter((item) => item.status === filter);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    title.current?.focus();
  }, []);

  return (
    <>
      <div className="ats-score-section">
        <div>
          <h2 id="ats-result-title" ref={title} tabIndex={-1}>Compatibilidad</h2>
          <p className="ats-description">
            {coverage.percentage === null
              ? "La oferta no contiene requisitos que se puedan puntuar."
              : `${coverage.earned} de ${coverage.possible} puntos en ${coverage.evaluated} ${coverage.evaluated === 1 ? "requisito evaluado" : "requisitos evaluados"}.`}
          </p>
        </div>
        <strong className="ats-score-value">{coverage.percentage === null ? "—" : `${coverage.percentage}%`}</strong>
        {coverage.percentage !== null && (
          <meter className="ats-meter" min={0} max={100} value={coverage.percentage} aria-label="Compatibilidad calculada" />
        )}
        {coverage.notEvaluated > 0 && (
          <p className="ats-score-note">
            {coverage.notEvaluated} {coverage.notEvaluated === 1 ? "elemento queda" : "elementos quedan"} fuera de la puntuación
            {coverage.requiredNotEvaluated > 0 && `, ${coverage.requiredNotEvaluated} ${coverage.requiredNotEvaluated === 1 ? "obligatorio" : "obligatorios"}`}.
            {coverage.representativeness !== "sufficient" && " Interpreta el porcentaje con cautela."}
          </p>
        )}
      </div>

      {offerHadNavigation && <p className="notice-warn">El texto parece incluir menús de LinkedIn. Revisa que solo aparezca la oferta que te interesa.</p>}
      {review && review.reports.length === 0 && (
        <p className="ats-score-note">La revisión semántica no está disponible en este navegador.</p>
      )}
      {review?.reports.map((report) => {
        const message = reviewerMessage(report);
        const label = report.kind === "generative" ? "Revisión con Ollama" : "Revisión con IA";
        if (message) return <p className="notice-warn" key={report.reviewerId}>{message}</p>;
        if (report.status !== "completed") return null;
        return (
          <p className="ats-review-note" key={report.reviewerId}>
            <strong>{label}</strong>: {report.accepted === 0
              ? "Sin sugerencias adicionales"
              : `${report.accepted} ${report.accepted === 1 ? "sugerencia por verificar" : "sugerencias por verificar"}`}
          </p>
        );
      })}

      <section className="ats-report-section" aria-labelledby="ats-requirements">
        <h3 id="ats-requirements">Requisitos y evidencias</h3>
        {requirements.length > 0 ? (
          <>
            <div className="ats-filters" role="group" aria-label="Filtrar requisitos">
              {filters.map((option) => (
                <button key={option} type="button" onClick={() => setFilter(option)} aria-pressed={filter === option}>
                  {option === "all" ? "Todos" : states[option].label}
                  <span>{option === "all" ? requirements.length : coverage.counts[option]}</span>
                </button>
              ))}
            </div>
            {visible.length ? visible.map((item) => (
              <RequirementRow key={item.requirement.id} item={item} suggestions={review?.suggestions[item.requirement.id] ?? []} />
            )) : <p className="ats-description">No hay requisitos con este estado.</p>}
          </>
        ) : <p className="ats-description">No se detectaron requisitos. Prueba con la descripción completa de la oferta.</p>}
      </section>

      <section className="ats-report-section" aria-labelledby="ats-recommendations">
        <h3 id="ats-recommendations">Recomendaciones de mejora</h3>
        {recommendations.length > 0 ? (
          <ul className="ats-recommendations">
            {recommendations.map((item, index) => <li key={index}>{item.message}</li>)}
          </ul>
        ) : <p className="ats-description">No hay recomendaciones adicionales.</p>}
      </section>
    </>
  );
}

export function AtsResults(props: {
  analysis?: AnalysisResult;
  review?: HybridReview;
  offerHadNavigation: boolean;
}) {
  return (
    <section className={`card ats-card ats-results ${props.analysis ? "" : "max-[959px]:hidden"}`} aria-labelledby="ats-result-title">
      {props.analysis ? <AnalysisReport {...props} analysis={props.analysis} /> : (
        <div className="ats-results-empty">
          <div className="ats-empty-symbol" aria-hidden="true"><span /><span /><span /></div>
          <h2 id="ats-result-title">Resultado del análisis</h2>
          <p>Añade tu CV y una oferta para ver la puntuación, las evidencias y los requisitos que quedan por cubrir.</p>
        </div>
      )}
    </section>
  );
}

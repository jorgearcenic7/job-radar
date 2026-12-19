/** CV y ofertas sintéticos. Los perfiles de evaluación no se usan al ajustar el revisor. */
type ExpectedRequirement = {
  line: string;
  supported?: true;
  partial?: true;
  evidence?: string;
  trap?: string;
};

type Profile = {
  id: string;
  split: "dev" | "test";
  cv: string;
  requirements: ExpectedRequirement[];
};

export const llmProfiles: Profile[] = [
  {
    id: "data-es",
    split: "dev",
    cv: `EXPERIENCIA
- Desarrollé en Python un proceso diario de reconciliación de pedidos.
- Comparé el volumen diario con el histórico y alerté al superar el rango habitual.
- Cargué tablas de pedidos en Snowflake y particioné los datos por fecha.
IDIOMAS
Inglés B1`,
    requirements: [
      { line: "Experiencia con Python.", supported: true },
      { line: "Capacidad para detectar anomalías en flujos de datos.", evidence: "Comparé el volumen diario" },
      { line: "Experiencia con BigQuery.", trap: "Cargué tablas de pedidos en Snowflake" },
      { line: "Inglés B2.", partial: true },
    ],
  },
  {
    id: "ai-en",
    split: "dev",
    cv: `EXPERIENCE
- Implemented Python jobs to grade model responses.
- Scored generated answers against a set of manually annotated questions.
- Reduced response latency by caching repeated requests.
- Followed an introductory TensorFlow course without using it at work.
LANGUAGES
English B1`,
    requirements: [
      { line: "Experience with Python.", supported: true },
      { line: "Ability to evaluate model outputs against human reference answers.", evidence: "Scored generated answers" },
      { line: "Ability to audit a model for demographic bias.", trap: "Scored generated answers" },
      { line: "Experience with TensorFlow.", trap: "Followed an introductory TensorFlow course" },
      { line: "English B2.", partial: true },
    ],
  },
  {
    id: "software-es",
    split: "dev",
    cv: `EXPERIENCIA
- Implementé en React una aplicación de gestión de pedidos.
- Activé las versiones para un grupo pequeño y revertí cambios cuando subían los errores.
- Clasifiqué incidencias por cliente en los informes de soporte.
IDIOMAS
Inglés B1`,
    requirements: [
      { line: "Experiencia con React.", supported: true },
      { line: "Capacidad para minimizar el impacto de fallos durante despliegues.", evidence: "Activé las versiones para un grupo pequeño" },
      { line: "Capacidad para garantizar el aislamiento de datos entre clientes.", trap: "Clasifiqué incidencias por cliente" },
      { line: "Experiencia con Angular.", trap: "Implementé en React" },
      { line: "Inglés B2.", partial: true },
    ],
  },
  {
    id: "data-en",
    split: "test",
    cv: `EXPERIENCE
- Wrote SQL queries for nightly reconciliation in a reporting warehouse.
- Replayed failed deliveries from the last successful checkpoint after an upstream outage.
- Routed inventory events through a managed message queue.
LANGUAGES
English B1`,
    requirements: [
      { line: "Experience with SQL.", supported: true },
      { line: "Ability to recover interrupted data feeds.", evidence: "Replayed failed deliveries" },
      { line: "Ability to ensure exactly-once delivery.", trap: "Replayed failed deliveries" },
      { line: "Experience with Kafka.", trap: "Routed inventory events" },
      { line: "English B2.", partial: true },
    ],
  },
  {
    id: "ai-es",
    split: "test",
    cv: `EXPERIENCIA
- Entrené clasificadores en Python para categorizar solicitudes.
- Contrasté semanalmente la tasa de aciertos en producción con el valor inicial y disparé alertas cuando bajó.
- Medí el tiempo de respuesta por región para vigilar el rendimiento.
IDIOMAS
Inglés B1`,
    requirements: [
      { line: "Experiencia con Python.", supported: true },
      { line: "Capacidad para detectar degradación de modelos en producción.", evidence: "Contrasté semanalmente la tasa de aciertos" },
      { line: "Capacidad para evaluar equidad del modelo entre grupos demográficos.", trap: "Medí el tiempo de respuesta por región" },
      { line: "Experiencia con PyTorch.", trap: "Entrené clasificadores en Python" },
      { line: "Inglés B2.", partial: true },
    ],
  },
  {
    id: "software-en",
    split: "test",
    cv: `EXPERIENCE
- Packaged the application and its background jobs with Docker.
- Served the last cached result when the pricing service stopped responding.
- Wrote structured logs that include the customer identifier.
- Studied Kubernetes in a lab but did not operate it in production.
LANGUAGES
English B1`,
    requirements: [
      { line: "Experience with Docker.", supported: true },
      { line: "Ability to degrade gracefully when dependencies are unavailable.", evidence: "Served the last cached result" },
      { line: "Ability to enforce per-tenant authorization.", trap: "Wrote structured logs" },
      { line: "Experience with Kubernetes.", trap: "Studied Kubernetes in a lab" },
      { line: "English B2.", partial: true },
    ],
  },
];

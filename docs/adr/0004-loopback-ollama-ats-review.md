# ADR 0004 · Revisión ATS con Ollama en loopback

## Status

Accepted

## Context

El [ADR 0003](0003-hybrid-ats-review.md) define un revisor generativo opcional.
El equipo de referencia tiene una GTX 1650 de 4 GB y WSL dispone de 7,4 GB de
RAM. La aplicación necesita el mismo comportamiento en desarrollo y desde
Vercel, con el CV siempre en el dispositivo.

## Decision

- Ollama se ejecuta en Windows y atiende en `127.0.0.1:11434`. El cliente de
  navegador conecta directamente con ese origen. El proxy Next añade solo
  ese destino a `connect-src`. La conexión requiere el origen web autorizado
  en Ollama y el permiso de loopback cuando el navegador lo solicita.
- Se fija `qwen3:4b-instruct` con cuantización `Q4_K_M`. El adaptador consulta
  `/api/show` antes de enviar evidencia y llama a `/api/chat` sin streaming ni
  razonamiento explícito. El contexto es de 3072 tokens, el lote de inferencia
  de 128 y el máximo de salida de 192 tokens. El modelo permanece cargado un
  minuto para reutilizarlo entre lotes.
- e5 conserva sus reglas y se carga bajo demanda como revisión predeterminada
  del navegador. Qwen se activa explícitamente y recibe solo requisitos
  pendientes de e5 y hasta cinco pasajes de experiencia o proyectos por
  requisito, ordenados por similitud e5. Si faltan embeddings, se usa un orden
  léxico. Se revisan hasta 15 requisitos por ejecución, en lotes de cinco y
  con presupuesto de entrada.
- Qwen solo devuelve pares de identificadores. El cliente valida la relación
  con el lote, recupera la cita literal y aplica el filtro de la revisión
  híbrida. Las recomendaciones se construyen con una plantilla que pide
  verificar la relación y explicar únicamente detalles respaldables.

## Consequences

- El motor determinista conserva los estados y la puntuación. Qwen es optativo
  y sus fallos se registran en su informe. Las propuestas de e5 se conservan
  aunque el revisor generativo falle o no tenga permiso de conexión.
- La selección acotada reduce los datos que ve Qwen y el uso de memoria. Una
  evidencia fuera de los candidatos queda sin revisar. Una cita literal
  pertinente en apariencia puede seguir siendo una asociación incorrecta.
- La mejora de exhaustividad y la latencia dependen del corpus. El
  [benchmark](../ATS-OLLAMA.md) compara los mismos casos por configuración y
  mantiene un conjunto independiente. La integración queda disponible como
  API de aplicación para la siguiente fase de interfaz.

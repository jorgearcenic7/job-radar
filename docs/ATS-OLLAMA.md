# Revisión ATS local con Qwen3 y Ollama

El navegador usa multilingual-e5-small como revisión predeterminada del
resultado determinista. La revisión avanzada con Qwen3 4B Instruct
cuantizado se habilita expresamente y propone citas del CV para requisitos
pendientes de e5. Las tres modalidades conservan la puntuación y los estados
calculados por el motor.

## Instalación en Windows

1. Instala [Ollama para Windows](https://docs.ollama.com/windows) y comprueba
   que el controlador NVIDIA reconoce la GTX 1650 con `nvidia-smi`.
2. Descarga el modelo desde PowerShell con `ollama pull qwen3:4b-instruct`.
   `ollama show qwen3:4b-instruct` debe indicar `Q4_K_M`. Sus pesos ocupan
   unos 2,5 GB. [Ficha del modelo](https://ollama.com/library/qwen3:4b-instruct-2507-q4_K_M).
3. Para aplicar la configuración a una sesión nueva, cierra Ollama desde la
   bandeja de Windows y ejecuta lo siguiente en PowerShell. Mantén abierta la
   consola mientras uses la revisión.

```powershell
$env:OLLAMA_HOST = '127.0.0.1:11434'
$env:OLLAMA_ORIGINS = 'http://localhost:3000,http://127.0.0.1:3000,https://job-radar-snowy.vercel.app'
$env:OLLAMA_NO_CLOUD = '1'
$env:OLLAMA_NUM_PARALLEL = '1'
$env:OLLAMA_MAX_LOADED_MODELS = '1'
ollama serve
```

Incluye el origen HTTPS exacto de tu Vercel o preview de confianza.
`OLLAMA_ORIGINS` añade estos orígenes a los locales que Ollama trae por
defecto. La configuración permanece en loopback. Mantén Ollama fuera de la LAN
y de internet y evita comodines en los orígenes. Para dejar la configuración
como preferencia de usuario de Windows, guarda las mismas variables y reinicia
la aplicación de bandeja. [Configuración oficial](https://docs.ollama.com/faq).

`ollama ps` muestra el reparto CPU/GPU, el contexto y cuándo se descargará
el modelo. La GTX 1650 puede descargar capas a CPU si falta VRAM. Windows
ejecuta Ollama con independencia de la RAM reservada a WSL.

## Asistente del panel

Al preparar una solicitud, el asistente resume la oferta, contesta preguntas, escribe un
mensaje, propone ajustes del CV y prepara la entrevista
([ADR 0008](adr/0008-local-assistant.md)). Usa la misma instalación, pero deja elegir
cualquier modelo de conversación instalado en el equipo; los de Ollama en la nube no
aparecen. La revisión ATS sigue usando `qwen3:4b-instruct`.

## Navegador y Vercel

Abre la web en Edge o Chrome de Windows. En desarrollo, el navegador puede
usar la web de Next desde WSL y Ollama desde Windows. En producción, el
navegador visita Vercel por HTTPS y llama a Ollama en su propio
`http://127.0.0.1:11434`. La política CSP de la aplicación permite ese destino
concreto, y Ollama acepta CORS para los orígenes configurados. Chrome y Edge
pueden pedir al usuario permiso para conectar con loopback. [Acceso a la red local en Chromium](https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access).

Privacidad: sin Qwen, el CV no sale del navegador (lectura, motor
determinista y e5 se ejecutan en la página y sus workers). Con Qwen activado,
el navegador envía a Ollama el texto de hasta 15 requisitos pendientes y hasta
cinco fragmentos de experiencia o proyectos del CV por requisito. Salen del
navegador hacia un proceso del mismo equipo, nunca hacia Vercel ni internet,
y su tratamiento depende de la configuración de Ollama. Por eso la guía fija
loopback, `OLLAMA_NO_CLOUD` y orígenes concretos.

En la web, la página `/ats` ofrece la casilla «Revisión avanzada con Ollama»:
al marcarla comprueba Ollama y el modelo, y solo entonces lo usa en el
siguiente análisis. Cada oferta del radar enlaza a esa página con «Analizar
mi CV».

La API sin interfaz está en `web/src/features/ats/review/index.ts`.
`runLocalAtsReview({ analysis, cvText })` carga e5 al encontrar los primeros
requisitos que pueden revisarse. Si el navegador no admite el worker o la
carga falla, sigue disponible el resultado determinista. La opción
`embeddings: false` permite pedir solo ese resultado.

Para activar la revisión avanzada, el cliente puede llamar a
`checkBrowserOllama(signal)` desde una acción explícita y luego pasar
`{ generative: createBrowserOllamaModel(), signal }` a `runLocalAtsReview`.
Sin ese parámetro, la aplicación no contacta con Ollama. Si se deniega el
permiso o se apaga Ollama, se conservan las propuestas de e5. La revisión
generativa tiene un límite de 120 segundos.

Para comprobar CORS antes de usar el ATS, ejecuta en Windows:

```powershell
curl.exe -i -X OPTIONS http://127.0.0.1:11434/api/show `
  -H 'Origin: https://job-radar-snowy.vercel.app' `
  -H 'Access-Control-Request-Method: POST' `
  -H 'Access-Control-Request-Headers: content-type'
```

Comprueba que `Access-Control-Allow-Origin` devuelve el origen exacto. Si
falta, revisa `OLLAMA_ORIGINS` y reinicia Ollama. Si la consola indica
`connect-src`, comprueba que la versión desplegada contiene este cambio.
Si el permiso del navegador se deniega, sigue con e5 y el motor determinista.

Validación en Edge 159 sin desplegar: el build de producción se sirvió por
HTTPS en local y Edge trató ese origen como red pública
(`--ip-address-space-overrides`), igual que con Vercel. Con el permiso de
loopback denegado, la solicitud se bloqueó antes de llegar a Ollama
(`LocalNetworkAccessPermissionDenied`) y la página siguió con e5. Con el
permiso concedido, `/api/show` y `/api/chat` respondieron 200 y la revisión
terminó. No hubo bloqueo por contenido mixto, CSP ni
`upgrade-insecure-requests`. La CSP desplegada ya incluye
`connect-src 'self' http://127.0.0.1:11434`. Sin `OLLAMA_ORIGINS`, Ollama
responde 403 al preflight del origen de Vercel. Otros navegadores no se han
validado.

## Comparación reproducible

Desde `web/`, prepara e5 y ejecuta el benchmark con Ollama activo:

```bash
npm run semantic:prepare
npm run llm:benchmark -- --split dev
npm run llm:benchmark -- --split test
```

Cuando WSL no comparte el loopback de Windows, ejecuta desde `web/` con Node
24 nativo de Windows:

```bash
node.exe "$(wslpath -w "$PWD/scripts/llm-benchmark.mjs")" --split test
```

El corpus original etiqueta relaciones semánticas que el determinista dejó
pendientes. Los perfiles sintéticos nuevos ejecutan el motor real y añaden
coincidencias exactas, requisitos parciales y trampas de Data Engineering,
AI Engineering y Software Engineering en español e inglés. El grupo
`dev` sirve para ajustar. El grupo `test` queda reservado para evaluar.
Ningún caso contiene un CV real. TP cuenta requisitos con la evidencia
esperada o acreditación correcta, FP cuenta acreditaciones o citas
incorrectas y FN cuenta requisitos positivos sin resultado. Las medias son
por CV y excluyen la carga inicial de e5. El primer CV puede incluir la
carga de Qwen.

### Evaluación independiente en la GTX 1650

| Corpus | Modo | TP | FP | FN | Media por CV |
| --- | --- | ---: | ---: | ---: | ---: |
| Original, 23 requisitos | Determinista | 0 | 0 | 13 | <1 ms |
| Original, 23 requisitos | e5 | 7 | 0 | 6 | 430 ms |
| Original, 23 requisitos | e5 + Qwen | 10 | 0 | 3 | 2,88 s |
| Sintético, 15 requisitos | Determinista | 3 | 1 | 3 | 3 ms |
| Sintético, 15 requisitos | e5 | 3 | 1 | 3 | 224 ms |
| Sintético, 15 requisitos | e5 + Qwen | 3 | 1 | 3 | 1,44 s |

Las tres modalidades conservaron los tres parciales esperados del corpus
nuevo. Qwen añadió tres aciertos al corpus original sin añadir falsos
positivos en evaluación. En los perfiles nuevos mantuvo la calidad de e5 y
aumentó la latencia. El falso positivo común fue una acreditación de
Kubernetes por parte del motor determinista en el perfil `software-en`.
Ollama mostró 3,3 GB de carga y un reparto de 70 % GPU y 30 % CPU con contexto
3072. El volumen de la muestra limita la generalización.

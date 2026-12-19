/*
Prepara los archivos del análisis semántico local para servirlos desde el propio dominio.

Descarga con curl una revisión fija de multilingual-e5-small de Hugging Face (conversión ONNX de Xenova,
licencia MIT del modelo original de intfloat), comprueba el tamaño y el SHA-256 de cada archivo y
trocea el modelo en partes de 20 MiB, por debajo del límite de 100 MB por archivo estático de
Vercel. Copia junto a él el runtime WASM de onnxruntime-web, el tokenizador y el worker.

Todo va a `<salida>/<versión>/`, cuyo nombre cambia con cualquier contenido, y
`<salida>/manifest.json` indica la versión vigente, los tamaños y los SHA-256 de cada parte. El
navegador comprueba esos SHA-256 antes de usar el modelo.

Los pesos no se guardan en Git: se descargan al compilar y se reutilizan desde
`.next/cache/job-radar-semantic/`, que Vercel y la caché de CI conservan entre compilaciones.
Ninguna descarga incluye datos del usuario: solo se piden los archivos fijados abajo.

Uso: node scripts/prepare-semantic-model.mjs [carpeta de salida, por defecto public/semantic]
*/
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import path from "node:path";

const repository = "Xenova/multilingual-e5-small";
const revision = "761b726dd34fb83930e26aab4e9ac3899aa1fa78";
const sources = {
  model: {
    file: "onnx/model_quantized.onnx",
    size: 118308185,
    sha256: "f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193",
  },
  tokenizer: {
    file: "tokenizer.json",
    size: 17082730,
    sha256: "0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39",
  },
  tokenizerConfig: {
    file: "tokenizer_config.json",
    size: 443,
    sha256: "a1d6bc8734a6f635dc158508bef000f8e2e5a759c7d92f984b2c86e5ff53425b",
  },
};
const partSize = 20 * 1024 * 1024;
const maxStaticFile = 100 * 1000 * 1000;

const root = path.resolve(import.meta.dirname, "..");
const out = path.resolve(
  process.argv[2] ?? path.join(root, "public", "semantic"),
);
const cache = path.join(root, ".next", "cache", "job-radar-semantic", revision);
const ortDist = path.join(root, "node_modules", "onnxruntime-web", "dist");
const runtimeFiles = [
  [path.join(ortDist, "ort.wasm.min.mjs"), "runtime/ort.wasm.min.mjs"],
  [
    path.join(ortDist, "ort-wasm-simd-threaded.mjs"),
    "runtime/ort-wasm-simd-threaded.mjs",
  ],
  [
    path.join(ortDist, "ort-wasm-simd-threaded.wasm"),
    "runtime/ort-wasm-simd-threaded.wasm",
  ],
  [
    path.join(
      root,
      "node_modules",
      "@huggingface",
      "tokenizers",
      "dist",
      "tokenizers.min.mjs",
    ),
    "runtime/tokenizers.min.mjs",
  ],
];

// El worker está escrito en TypeScript sin sintaxis que necesite compilarse: basta con quitar los
// tipos y cambiar la extensión de las importaciones relativas por la que se publica.
const workerDir = path.join(
  root,
  "src",
  "features",
  "ats",
  "cv-match",
  "infrastructure",
  "semantic-worker",
);
const workerModules = ["worker", "embedder", "compact-unigram"];

function workerModule(name) {
  const source = fs.readFileSync(path.join(workerDir, `${name}.ts`), "utf8");
  const code = stripTypeScriptTypes(source, { mode: "strip" }).replace(
    /(from\s+["']\.\/[\w-]+)\.ts(["'])/g,
    "$1.mjs$2",
  );
  return Buffer.from(code);
}

const sha256 = (data) => crypto.createHash("sha256").update(data).digest("hex");

function download({ file, size, sha256: expected }) {
  const target = path.join(cache, file);
  try {
    const data = fs.readFileSync(target);
    if (data.length === size && sha256(data) === expected) {
      return data;
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  const url = `https://huggingface.co/${repository}/resolve/${revision}/${file}`;
  console.log(`Descargando ${url}`);
  const targetDir = path.dirname(target);
  fs.mkdirSync(targetDir, { recursive: true });
  const staging = fs.mkdtempSync(path.join(targetDir, ".download-"));
  const stagedFile = path.join(staging, "asset");
  try {
    // La descarga queda aislada de la caché y de la salida hasta verificar su contenido.
    execFileSync("curl", [
      "--disable",
      "--fail",
      "--silent",
      "--show-error",
      "--location",
      "--proto", "=https",
      "--proto-redir", "=https",
      "--max-filesize", String(size),
      "--max-time", "300",
      "--output", stagedFile,
      "--url", url,
    ]);
    const data = fs.readFileSync(stagedFile);
    if (data.length !== size) {
      throw new Error(`${file}: ${data.length} bytes, se esperaban ${size}`);
    }
    if (sha256(data) !== expected) {
      throw new Error(`${file}: SHA-256 inesperado`);
    }
    fs.renameSync(stagedFile, target);
    return data;
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

function main() {
  const model = download(sources.model);
  const tokenizer = download(sources.tokenizer);
  const tokenizerConfig = download(sources.tokenizerConfig);

  const files = [];
  for (
    let offset = 0, index = 0;
    offset < model.length;
    offset += partSize, index += 1
  ) {
    files.push({
      path: `model/model.onnx.part${index}`,
      data: model.subarray(offset, offset + partSize),
    });
  }
  files.push({ path: "model/tokenizer.json", data: tokenizer });
  files.push({ path: "model/tokenizer_config.json", data: tokenizerConfig });
  for (const [from, to] of runtimeFiles) {
    files.push({ path: to, data: fs.readFileSync(from) });
  }
  for (const name of workerModules) {
    files.push({ path: `${name}.mjs`, data: workerModule(name) });
  }

  for (const file of files) {
    if (file.data.length >= maxStaticFile) {
      throw new Error(`${file.path} supera el límite de archivo estático`);
    }
    file.sha256 = sha256(file.data);
  }
  // La versión resume todo el contenido: si cambia un archivo, cambia la carpeta y la caché.
  const version = `e5-small-${sha256(files.map((file) => file.sha256).join("")).slice(0, 12)}`;

  fs.rmSync(out, { recursive: true, force: true });
  for (const file of files) {
    const target = path.join(out, version, file.path);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, file.data);
  }

  const describe = (file) => ({
    path: file.path,
    size: file.data.length,
    sha256: file.sha256,
  });
  const modelParts = files.filter((file) =>
    file.path.startsWith("model/model.onnx.part"),
  );
  const manifest = {
    version,
    model: {
      name: "multilingual-e5-small",
      source: `https://huggingface.co/${repository}/tree/${revision}`,
      license: "MIT",
      parts: modelParts.map(describe),
      sha256: sources.model.sha256,
    },
    tokenizer: describe(
      files.find((file) => file.path === "model/tokenizer.json"),
    ),
    tokenizerConfig: describe(
      files.find((file) => file.path === "model/tokenizer_config.json"),
    ),
    runtime: files
      .filter((file) => !file.path.startsWith("model/"))
      .map(describe),
    // Lo que descarga el navegador la primera vez que se activa el análisis semántico.
    downloadBytes: files.reduce((total, file) => total + file.data.length, 0),
  };
  fs.writeFileSync(
    path.join(out, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  console.log(
    `Modelo semántico preparado en ${path.relative(root, out)}/${version} ` +
      `(${(manifest.downloadBytes / 1048576).toFixed(1)} MiB, ${files.length} archivos).`,
  );
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

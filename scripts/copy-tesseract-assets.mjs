import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const outDir = path.resolve("public/tesseract");
fs.mkdirSync(outDir, { recursive: true });

function safeCopy(src, destName) {
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(outDir, destName));
  }
}

try {
  const tessPkgJson = require.resolve("tesseract.js/package.json");
  const tessPkg = path.dirname(tessPkgJson);
  safeCopy(path.join(tessPkg, "dist/worker.min.js"), "worker.min.js");

  const tessRequire = createRequire(tessPkgJson);
  const corePkg = path.dirname(tessRequire.resolve("tesseract.js-core/package.json"));
  for (const file of fs.readdirSync(corePkg)) {
    if (file.startsWith("tesseract-core") && file.endsWith("-lstm.wasm.js")) {
      safeCopy(path.join(corePkg, file), file);
    }
  }

  const engPkg = path.dirname(require.resolve("@tesseract.js-data/eng/package.json"));
  safeCopy(path.join(engPkg, "4.0.0_best_int/eng.traineddata.gz"), "eng.traineddata.gz");
} catch {
  // Ignore when dependencies are not yet installed.
}

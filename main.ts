// The Tidechart — hand-in program for make.fun's best maze game bounty.
// Copies game/ and screenshots/ from this repository into the output
// directory and writes dossier.json with the kit's buildDossier, so the
// dossier is byte for byte the one the gate rebuilds from the same files.
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || "/output");

function copyTree(name: string): void {
  cpSync(join(repoRoot, name), join(outputDir, name), {
    recursive: true,
    dereference: false,
    force: true,
  });
}

mkdirSync(outputDir, { recursive: true });
copyTree("game");
copyTree("screenshots");

// The dossier text cap the bounty rules name: 160 KiB of source text.
const dossier = buildDossier(repoRoot, { text_max_bytes: 163840 });
writeFileSync(join(outputDir, "dossier.json"), dossier);
console.log(
  "The Tidechart handed in: game/, screenshots/ and dossier.json (" +
    dossier.length +
    " bytes) written to " +
    outputDir,
);

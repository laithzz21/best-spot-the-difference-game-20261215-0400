// Twinlight Harbour — hand-in for best-spot-the-difference-game-20261215-0400.
//
// The entry is the single self-contained page under game/ plus the four
// staged screenshots under screenshots/. This program (Node 22, standard
// library only, no build step) mirrors both trees into the output
// directory and records the hand-in as dossier.json, built by the
// vendored make.fun library under the competition's caps. The grader
// puts the output at /output; for a local rehearsal point
// MAKEFUN_OUTPUT_DIR at a scratch folder instead:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The copy is a plain recursive mirror and buildDossier is a pure
// function of the copied trees, so repeated runs produce
// byte-identical dossiers.

import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError } from "./vendor/makefun-game.ts";
import type { DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const destination = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// Caps the scorer applies to this bounty: dossier text budget, at most
// four screenshots of 256 KiB each, and the bounds on the game tree.
const limits: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`twinlight hand-in: ${message}`);
  process.exit(1);
}

function mirrorTree(name: string): number {
  const source = join(here, name);
  if (!existsSync(source) || !statSync(source).isDirectory()) {
    fail(`${name}/ is missing beside main.ts — nothing to hand in`);
  }
  cpSync(source, join(destination, name), { recursive: true });
  return readdirSync(join(destination, name)).filter((n) => !n.startsWith(".")).length;
}

if (!existsSync(join(here, "game", "index.html"))) {
  fail("game/index.html is missing — the harbour has no twin");
}

// The game must play offline from its own files: refuse to hand in a
// page that reaches for the network (the dossier judge would too).
const page = readFileSync(join(here, "game", "index.html"), "utf8");
if (page.length < 4096) fail("game/index.html is suspiciously small — is the harbour drawn?");
for (const pattern of [/https?:\/\//i, /<script[^>]+src=/i, /<link[^>]+href=/i, /<img[^>]+src=/i]) {
  if (pattern.test(page)) fail(`game/index.html matches ${pattern} — external references are not allowed`);
}

// Fail early, with a readable reason, if the screenshots tree could
// never pass the dossier caps — better than a refusal after copying.
const shotFiles = existsSync(join(here, "screenshots"))
  ? readdirSync(join(here, "screenshots")).filter((n) => !n.startsWith(".")).sort()
  : [];
if (shotFiles.length < 3 || shotFiles.length > limits.screenshots.max) {
  fail(`screenshots/ must hold 3 or 4 images, found ${shotFiles.length}`);
}
for (const name of shotFiles) {
  if (!/\.(jpe?g|png)$/i.test(name)) fail(`screenshots/${name} is not a JPEG or PNG`);
  const bytes = statSync(join(here, "screenshots", name)).size;
  if (bytes > limits.screenshots.max_bytes) {
    fail(`screenshots/${name} is ${bytes} bytes, over the 256 KiB cap`);
  }
}

mkdirSync(destination, { recursive: true });
mirrorTree("game");
const shotCount = mirrorTree("screenshots");

try {
  const dossier = buildDossier(destination, limits);
  writeFileSync(join(destination, "dossier.json"), dossier);
  // A short fingerprint makes it obvious at a glance whether two runs —
  // local rehearsal and grader — handed in exactly the same dossier.
  const fingerprint = createHash("sha256").update(dossier).digest("hex").slice(0, 16);
  console.log(
    `twinlight hand-in: game/, screenshots/ (${shotCount} shots) and ` +
      `dossier.json (${dossier.length} bytes, sha256:${fingerprint}…) ` +
      `written to ${destination}`,
  );
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`twinlight hand-in: buildDossier refused this entry: ${err.message}`);
    if (err.limit) console.error(`twinlight hand-in: cap exceeded: ${err.limit}`);
    process.exit(1);
  }
  throw err;
}

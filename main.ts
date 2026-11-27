// Token Radar — the entrypoint.
//
// Reads the sealed DefiLlama snapshot, scores every pre-token protocol with the
// radar-2 model in lib/model.ts, and writes the ranked board, the dashboard's
// data file, the dashboard itself, the screenshots and the dossier into the
// output directory. Standard library only, no network, and every run writes
// the same bytes: the snapshot is frozen, the model is deterministic, and the
// files are copied in name order.

import { copyFileSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

/** The value after a `--name value` or `--name=value` flag, or null when the flag is absent. */
function flagValue(argv: string[], name: string): string | null {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === name) return i + 1 < argv.length ? argv[i + 1]! : null;
    if (arg.startsWith(`${name}=`)) return arg.slice(name.length + 1);
  }
  return null;
}

/** Copy a directory tree into `to`, files in name order, and count the files copied. */
function copyTree(from: string, to: string): number {
  mkdirSync(to, { recursive: true });
  let copied = 0;
  for (const name of readdirSync(from).sort()) {
    const source = join(from, name);
    const target = join(to, name);
    if (statSync(source).isDirectory()) copied += copyTree(source, target);
    else {
      copyFileSync(source, target);
      copied += 1;
    }
  }
  return copied;
}

function main(): void {
  const argv = process.argv.slice(2);
  const inputPath = flagValue(argv, '--input') ?? '/input/snapshot.json';
  const outDir =
    flagValue(argv, '--output') ?? process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const here = dirname(fileURLToPath(import.meta.url));

  const snapshot = parseSnapshot(readFileSync(inputPath, 'utf8'));
  const { board, radar } = buildRadar(snapshot);
  const issue = boardIssue(board, snapshot);
  if (issue !== null) throw new Error(`token radar: the board is refused: ${issue}`);

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`, 'utf8');
  writeFileSync(join(outDir, 'data.js'), dataScript(radar), 'utf8');
  const dashboardFiles = copyTree(join(here, 'dashboard'), join(outDir, 'dashboard'));
  const shotFiles = copyTree(join(here, 'screenshots'), join(outDir, 'screenshots'));
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, { text_max_bytes: 65536 }));

  console.log(
    `token radar: ${snapshot.protocols.length} protocols, ` +
      `${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored ` +
      `(${radar.early_size} early, ${radar.live_size} live set aside)`,
  );
  console.log(
    `token radar: wrote ${outDir}/board.json, ${outDir}/data.js, ` +
      `${outDir}/dashboard (${dashboardFiles} files), ` +
      `${outDir}/screenshots (${shotFiles} images) and ${outDir}/dossier.json`,
  );
}

main();

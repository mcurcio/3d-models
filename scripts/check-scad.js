#!/usr/bin/env node
/**
 * Compile-check OpenSCAD files by rendering them to temporary STL files.
 *
 * Usage:
 *   npm run check:scad
 *   npm run check:scad -- legacy/openscad/side_cleat.scad
 */

import { existsSync, mkdtempSync, readdirSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { basename, dirname, extname, join, resolve } from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

const applicationsDir = '/Applications';

/** macOS app bundles named /Applications/OpenSCAD*.app (plain OpenSCAD.app first, then newest name first). */
function appBundleCandidates() {
  if (!existsSync(applicationsDir)) return [];
  return readdirSync(applicationsDir)
    .filter((name) => /^OpenSCAD.*\.app$/.test(name))
    .sort((a, b) => (a === 'OpenSCAD.app' ? -1 : b === 'OpenSCAD.app' ? 1 : b.localeCompare(a)))
    .map((name) => join(applicationsDir, name, 'Contents', 'MacOS', 'OpenSCAD'))
    .filter((bin) => existsSync(bin));
}

function findOpenScad() {
  const pathResult = spawnSync('openscad', ['--version'], { encoding: 'utf8' });
  if (!pathResult.error) return 'openscad';

  const [bundle] = appBundleCandidates();
  if (bundle) return bundle;

  throw new Error(
    `OpenSCAD was not found. Install it or add "openscad" to PATH. Checked ${applicationsDir}/OpenSCAD*.app.`
  );
}

function findScadFiles() {
  const args = process.argv.slice(2).filter((arg) => !arg.startsWith('-'));
  if (args.length > 0) return args;

  const scadDir = resolve(rootDir, 'legacy', 'openscad');
  return readdirSync(scadDir)
    .filter((file) => extname(file) === '.scad')
    .map((file) => `legacy/openscad/${file}`);
}

const openscad = findOpenScad();
const files = findScadFiles();
const tempDir = mkdtempSync(join(tmpdir(), 'scad-check-'));

let failed = false;

try {
  for (const file of files) {
    const source = resolve(rootDir, file);
    const output = join(tempDir, `${basename(file, '.scad')}.stl`);

    console.log(`Checking ${file}...`);

    const result = spawnSync(openscad, ['-o', output, source], {
      cwd: rootDir,
      encoding: 'utf8',
    });

    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);

    if (result.status !== 0) {
      failed = true;
      console.error(`Failed: ${file}`);
    }
  }
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}

if (failed) process.exit(1);

console.log(`Checked ${files.length} OpenSCAD file(s).`);

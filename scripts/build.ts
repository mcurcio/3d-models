#!/usr/bin/env node
/**
 * TypeScript build pipeline: src/models/*.ts → stl/<name>.stl (binary STL).
 *
 * Usage:
 *   npm run build                                     # every model in src/models/
 *   npm run build -- src/models/my-model.ts           # one model (positional path)
 *   npm run build -- --model=src/models/my-model.ts   # one model (flag form)
 *
 * A model file must export `main` (or a default export) returning Geom3 | Geom3[].
 * Building all models also checks that every `VARIANTS` key in src/cleat/variants.ts
 * has a matching src/models/french-cleat-<key>.ts wrapper, and fails if not.
 */

import { writeFileSync, mkdirSync, readdirSync, existsSync } from 'fs';
import { resolve, dirname, basename, extname } from 'path';
import { fileURLToPath } from 'url';
import { meshHealth, toBinaryStl, watertightMesh } from './watertight.js';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { VARIANTS } from '../src/cleat/variants.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

const USAGE = 'Usage: tsx scripts/build.ts [src/models/<name>.ts | --model=src/models/<name>.ts]';

/** Parse argv into an optional single model path; any other argument is an error. */
function parseArgs(argv: string[]): string | undefined {
  let model: string | undefined;
  for (const arg of argv) {
    let candidate: string;
    if (arg.startsWith('--model=')) {
      candidate = arg.slice('--model='.length);
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option '${arg}'. ${USAGE}`);
    } else {
      candidate = arg;
    }
    if (model !== undefined) {
      throw new Error(`Only one model path may be given (got '${model}' and '${candidate}'). ${USAGE}`);
    }
    if (!candidate.endsWith('.ts') || !existsSync(resolve(rootDir, candidate))) {
      throw new Error(`Model file '${candidate}' not found (expected a .ts path relative to the repo root). ${USAGE}`);
    }
    model = candidate;
  }
  return model;
}

async function buildModel(modelFile: string): Promise<void> {
  const outputName = basename(modelFile, '.ts');
  const outputPath = resolve(rootDir, 'stl', `${outputName}.stl`);

  console.log(`🔨 Building ${outputName}.stl from ${modelFile}...`);

  // Dynamically import the TypeScript module
  const modulePath = resolve(rootDir, modelFile);
  const module = await import(modulePath);

  // Get the main function
  const mainFn = module.main || module.default;
  if (!mainFn) {
    throw new Error(`No 'main' or 'default' export found in ${modelFile}`);
  }

  // Call main to get geometry
  const geometry: Geom3 | Geom3[] = await mainFn({});

  // Ensure stl directory exists
  mkdirSync(dirname(outputPath), { recursive: true });

  // Closed (watertight) mesh: slicers reject the hairline cracks JSCAD's CSG leaves.
  const mesh = watertightMesh(geometry);
  const health = meshHealth(mesh);
  const stl = toBinaryStl(mesh);
  writeFileSync(outputPath, stl);

  console.log(`✅ Generated: stl/${outputName}.stl (${stl.length} bytes, ${mesh.triangles.length} triangles)`);
  if (health.openEdges) {
    throw new Error(`${outputName}: mesh not closed — ${health.openEdges} open edges`);
  }
  if (health.overSharedEdges) {
    console.warn(`⚠️  ${outputName}: ${health.overSharedEdges} edges shared by more than two faces (non-manifold geometry in the model)`);
  }
}

/** Every VARIANTS key must ship as src/models/french-cleat-<key>.ts (one STL per preset). */
function checkVariantModels(): void {
  const missing = Object.keys(VARIANTS)
    .map(key => `src/models/french-cleat-${key}.ts`)
    .filter(file => !existsSync(resolve(rootDir, file)));
  if (missing.length > 0) {
    throw new Error(
      `VARIANTS entries without a model file (add a wrapper, see src/models/french-cleat-wall-standard.ts):\n  ${missing.join('\n  ')}`
    );
  }
}

async function buildAll(): Promise<void> {
  checkVariantModels();

  const modelsDir = resolve(rootDir, 'src', 'models');
  const files = readdirSync(modelsDir);
  const modelFiles = files
    .filter(f => extname(f) === '.ts' && !f.endsWith('.d.ts'))
    .map(f => `src/models/${f}`);

  if (modelFiles.length === 0) {
    console.log('No models found in src/models/');
    return;
  }

  console.log(`Found ${modelFiles.length} model(s) to build\n`);

  for (const modelFile of modelFiles) {
    try {
      await buildModel(modelFile);
    } catch (error) {
      console.error(`❌ Failed to build ${modelFile}:`, error);
      process.exitCode = 1;
    }
  }
}

async function build(): Promise<void> {
  let modelFile: string | undefined;
  try {
    modelFile = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`❌ ${error instanceof Error ? error.message : String(error)}`);
    process.exit(2);
  }
  try {
    if (modelFile) {
      await buildModel(modelFile);
    } else {
      await buildAll();
    }
  } catch (error) {
    console.error(`❌ Build failed:`, error);
    process.exit(1);
  }
}

build();

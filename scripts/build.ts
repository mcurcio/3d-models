#!/usr/bin/env node
/**
 * TypeScript Build Pipeline for JSCAD
 * 
 * Usage:
 *   tsx scripts/build.ts              # Build all models in src/models/
 *   tsx scripts/build.ts --model=src/models/my-model.ts  # Build specific file
 * 
 * With watch mode (via tsx watch):
 *   tsx watch scripts/build.ts        # Auto-rebuild on changes
 */

import { writeFileSync, mkdirSync, readdirSync } from 'fs';
import { resolve, dirname, basename, extname } from 'path';
import { fileURLToPath } from 'url';
import { meshHealth, toBinaryStl, watertightMesh } from './watertight.js';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

// Parse arguments
const args = process.argv.slice(2);
const modelArg = args.find(a => a.startsWith('--model='));

async function buildModel(modelFile: string): Promise<void> {
  const outputName = basename(modelFile, '.ts').replace('.js', '');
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

async function buildAll(): Promise<void> {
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

async function build() {
  try {
    if (modelArg) {
      // Build single specified model
      const modelFile = modelArg.replace('--model=', '');
      await buildModel(modelFile);
    } else {
      // Build all models
      await buildAll();
    }
  } catch (error) {
    console.error(`❌ Build failed:`, error);
    process.exit(1);
  }
}

build();

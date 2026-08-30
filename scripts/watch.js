#!/usr/bin/env node
/**
 * Watch mode for JSCAD - auto-regenerates STL on file changes
 * 
 * Usage: npm run watch
 * Or:    npm run watch -- --model=src/models/my-model.js
 */

import { spawn } from 'child_process'
import { watch } from 'chokidar'
import { resolve, dirname, basename } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const rootDir = resolve(__dirname, '..')

// Parse arguments
const args = process.argv.slice(2)
const modelArg = args.find(a => a.startsWith('--model='))
const modelFile = modelArg ? modelArg.replace('--model=', '') : 'src/index.js'
const outputName = basename(modelFile, '.js')

const modelPath = resolve(rootDir, modelFile)
const outputDir = resolve(rootDir, 'stl')

console.log(`👁️  Watching: ${modelFile}`)
console.log(`📁 Output directory: stl/`)
console.log('🔄 Press Ctrl+C to stop\n')

let isBuilding = false

async function build() {
  if (isBuilding) return
  isBuilding = true
  
  console.log(`🔨 Building ${outputName}.stl...`)
  
  const proc = spawn('npx', [
    'jscad',
    modelPath,
    '-o', `${outputDir}/${outputName}.stl`
  ], {
    cwd: rootDir,
    stdio: 'pipe'
  })
  
  let output = ''
  proc.stdout.on('data', (data) => { output += data })
  proc.stderr.on('data', (data) => { output += data })
  
  proc.on('close', (code) => {
    isBuilding = false
    if (code === 0) {
      console.log(`✅ Generated: stl/${outputName}.stl\n`)
    } else {
      console.log(`❌ Build failed:\n${output}\n`)
    }
  })
}

// Initial build
build()

// Watch for changes
const watcher = watch(['src/**/*.js'], {
  cwd: rootDir,
  ignoreInitial: true
})

watcher.on('change', build)
watcher.on('add', build)
watcher.on('unlink', build)

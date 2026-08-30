# 3D Models - JSCAD V2 Pipeline

A modern JSCAD V2 workflow for parametric 3D modeling with real-time preview and automated STL generation.

## Quick Start

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **Install VSCode Extensions:**
   - [JSCAD Preview](https://marketplace.visualstudio.com/items?itemName=codingwell-net.codingwell-vscode-jscad) - Real-time preview of `.js` files
   - [3D Viewer](https://marketplace.visualstudio.com/items?itemName=slevesque.vscode-3dviewer) - STL preview with hot reload

3. **Start development:**

   ```bash
   # Watch mode - auto-regenerates STL on file changes
   npm run dev
   
   # Or build once
   npm run build
   ```

4. **Preview models:**
   - Open `src/index.js` → Run "JSCAD: Preview" command (Ctrl+Shift+P)
   - Open `stl/index.stl` → Auto-preview in 3D Viewer

## Project Structure

```
src/
  index.js              # Main entry point - define getParameterDefinitions() for MakerLab
  lib/
    utils.js            # Common modeling utilities
    hardware.js         # Screws, nuts, mounting holes library
  models/
    doorbell-bracket.js # Individual model files
stl/                    # Generated STL outputs (gitignored)
```

## Commands

| Command | Description |
|---------|-------------|
| `npm run build` | Generate STL from src/index.js |
| `npm run build:model -- src/models/my-model.js` | Generate STL from specific file |
| `npm run watch` / `npm run dev` | Watch mode - auto-regenerate on changes |
| `npm run clean` | Delete all generated STL files |

## Creating New Models

1. Create a new file in `src/models/my-model.js`
2. Export a function that returns geometry:

   ```javascript
   import { cube, sphere } from '@jscad/modeling'
   
   export function myModel() {
     return cube({ size: 10 })
   }
   ```

3. Import and use in `src/index.js`:

   ```javascript
   import { myModel } from './models/my-model.js'
   export const main = () => myModel()
   ```

4. Right-click `src/index.js` → "JSCAD: Preview" for real-time preview

## MakerLab Compatibility

To make models parametric for MakerLab upload, export `getParameterDefinitions()`:

```javascript
export const getParameterDefinitions = () => [
  { name: 'width', type: 'number', initial: 100, caption: 'Width (mm):' },
  { name: 'height', type: 'number', initial: 50, caption: 'Height (mm):' },
]

export const main = ({ width = 100, height = 50 }) => {
  return cube({ size: [width, height, 10] })
}
```

## Reusable Components

Import from `lib/hardware.js` for standardized hardware:

```javascript
import { m3Countersunk, mountingHoles, holePatterns } from '../lib/hardware.js'

// Single hole
const hole = m3Countersunk(10)

// Pattern of holes
const positions = holePatterns.fourCorners(50, 80, inset=5)
const holes = mountingHoles(positions, m3Countersunk, 10)
```

## File Format

This project uses **JSCAD V2 ES modules** syntax. Key differences from V1:

| V1 (Old) | V2 (This project) |
|----------|-------------------|
| `cube({size: [1,2,3]})` | `cube({size: [1,2,3]})` |
| Implicit imports | `import { cube } from '@jscad/modeling'` |
| `main()` returns geometry | `export const main = () => geometry` |
| `.setColor([r,g,b])` | `.colorize([r,g,b], geometry)` |

See [JSCAD V2 Documentation](https://openjscad.xyz/docs/) for full API reference.

/**
 * Text as filled glyph outlines from a real font file, for raised or engraved lettering.
 *
 * JSCAD's own `vectorText` only has one single-stroke font. This reads TTF/OTF/WOFF
 * outlines and builds each glyph as one closed 2D shape with its holes, so extruding it
 * needs no 2D booleans (which break `extrudeLinear`; see the jscad-modeling-traps skill).
 *
 * @module text
 */

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import modeling from '@jscad/modeling';
import type { Geom2 } from '@jscad/modeling/src/geometries/geom2';
import opentype from 'opentype.js';

const { geom2 } = modeling.geometries;
const require = createRequire(import.meta.url);

type Point2 = [number, number];

/** Fonts available to models, as installed font files. */
export const FONTS = {
  /** Old-style small capitals cut from 17th-century type; SIL Open Font License. */
  imFellEnglishSC: '@fontsource/im-fell-english-sc/files/im-fell-english-sc-latin-400-normal.woff',
} as const;

export type FontName = keyof typeof FONTS;

export interface OutlinedTextOptions {
  readonly text: string;
  readonly font: FontName;
  /** Finished width of the ink, in mm; the text scales uniformly to fit it. */
  readonly width: number;
  /** Extra space between letters, as a fraction of the font size. */
  readonly tracking?: number;
  /** Largest distance (mm) an outline may move when its points are thinned out. */
  readonly tolerance?: number;
}

const loaded = new Map<FontName, opentype.Font>();

function loadFont(name: FontName): opentype.Font {
  const cached = loaded.get(name);
  if (cached) return cached;
  const file = readFileSync(require.resolve(FONTS[name]));
  const font = opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  loaded.set(name, font);
  return font;
}

/** Straight segments per curve, before thinning. */
const CURVE_STEPS = 8;

/** Closed contours (y up) of a glyph path, curves flattened. */
function contoursOf(path: opentype.Path): Point2[][] {
  const contours: Point2[][] = [];
  let ring: Point2[] = [];
  const close = (): void => {
    if (ring.length > 2) contours.push(ring);
    ring = [];
  };
  for (const c of path.commands) {
    if (c.type === 'Z') { close(); continue; }
    const end: Point2 = [c.x, -c.y];
    if (c.type === 'M') { close(); ring.push(end); continue; }
    const start = ring[ring.length - 1]!;
    const controls: Point2[] =
      c.type === 'Q' ? [[c.x1, -c.y1]] : c.type === 'C' ? [[c.x1, -c.y1], [c.x2, -c.y2]] : [];
    if (controls.length === 0) { ring.push(end); continue; }
    for (let i = 1; i <= CURVE_STEPS; i++) ring.push(bezierPoint([start, ...controls, end], i / CURVE_STEPS));
  }
  close();
  return contours;
}

/** De Casteljau evaluation for a curve of any degree. */
function bezierPoint(points: Point2[], t: number): Point2 {
  if (points.length === 1) return points[0]!;
  return bezierPoint(
    points.slice(1).map((p, i): Point2 => {
      const q = points[i]!;
      return [q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t];
    }),
    t,
  );
}

/** Douglas-Peucker thinning of a closed ring. */
function thin(ring: Point2[], tolerance: number): Point2[] {
  const open = ring.filter((p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6;
  });
  const reduce = (points: Point2[]): Point2[] => {
    const a = points[0]!;
    const b = points[points.length - 1]!;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let worst = 0;
    let at = 0;
    points.slice(1, -1).forEach((p, i) => {
      const off = length === 0
        ? Math.hypot(p[0] - a[0], p[1] - a[1])
        : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / length;
      if (off > worst) { worst = off; at = i + 1; }
    });
    if (worst <= tolerance) return [a, b];
    return [...reduce(points.slice(0, at + 1)).slice(0, -1), ...reduce(points.slice(at))];
  };
  return reduce([...open, open[0]!]).slice(0, -1);
}

const signedArea = (ring: Point2[]): number =>
  ring.reduce((sum, p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    return sum + (p[0] * q[1] - q[0] * p[1]) / 2;
  }, 0);

function contains(ring: Point2[], [x, y]: Point2): boolean {
  let inside = false;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) inside = !inside;
  });
  return inside;
}

/** One 2D shape from nested contours: solids counter-clockwise, holes clockwise. */
function shapeFrom(contours: Point2[][]): Geom2 {
  const sides = contours.flatMap((ring) => {
    const depth = contours.filter((other) => other !== ring && contains(other, ring[0]!)).length;
    const wantPositive = depth % 2 === 0;
    const wound = signedArea(ring) > 0 === wantPositive ? ring : [...ring].reverse();
    return wound.map((p, i): [Point2, Point2] => [p, wound[(i + 1) % wound.length]!]);
  });
  return geom2.create(sides);
}

/** One 2D shape per printed glyph, centred on x = 0 with the baseline at y = 0. */
export function outlinedText(options: OutlinedTextOptions): Geom2[] {
  const { text, width, tracking = 0, tolerance = 0.03 } = options;
  if (!(width > 0)) throw new Error(`outlinedText: width ${width} must be positive`);
  const font = loadFont(options.font);
  const missing = [...text].filter((c) => font.charToGlyphIndex(c) === 0);
  if (missing.length > 0) throw new Error(`outlinedText: ${options.font} has no glyph for '${missing.join('')}'`);
  const layout = (size: number): opentype.Path[] => font.getPaths(text, 0, 0, size, { letterSpacing: tracking } as opentype.RenderOptions);
  const inkBounds = (paths: opentype.Path[]): [number, number] => {
    const boxes = paths.filter((p) => p.commands.length > 0).map((p) => p.getBoundingBox());
    return [Math.min(...boxes.map((b) => b.x1)), Math.max(...boxes.map((b) => b.x2))];
  };

  const [refLeft, refRight] = inkBounds(layout(100));
  if (!(refRight > refLeft)) throw new Error(`outlinedText: '${text}' has nothing to print in ${options.font}`);
  const paths = layout((100 * width) / (refRight - refLeft));
  const [left, right] = inkBounds(paths);
  const centre = (left + right) / 2;

  return paths
    .map((path) => contoursOf(path).map((ring) => thin(ring.map(([x, y]): Point2 => [x - centre, y]), tolerance)))
    .map((contours) => contours.filter((ring) => ring.length > 2))
    .filter((contours) => contours.length > 0)
    .map(shapeFrom);
}

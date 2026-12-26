#!/usr/bin/env node
import { deflateSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';

const file = process.argv[2];
const outputDir = process.argv[3] ?? 'previews';

if (!file) {
  console.error('Usage: node scripts/render-stl-preview.mjs <file.stl> [output-dir]');
  process.exit(1);
}

const width = 1200;
const height = 900;
const margin = 72;
const background = [248, 250, 252, 255];
const stroke = [39, 50, 64, 72];
const baseColor = [88, 139, 176];

function readBinaryStl(path) {
  const buffer = readFileSync(path);
  const triangleCount = buffer.readUInt32LE(80);
  const triangles = [];

  for (let index = 0; index < triangleCount; index += 1) {
    const offset = 84 + (index * 50);
    const vertices = [];

    for (let vertexIndex = 0; vertexIndex < 3; vertexIndex += 1) {
      const base = offset + 12 + (vertexIndex * 12);
      vertices.push([
        buffer.readFloatLE(base),
        buffer.readFloatLE(base + 4),
        buffer.readFloatLE(base + 8),
      ]);
    }

    triangles.push(vertices);
  }

  return triangles;
}

function rotateX(angle, [x, y, z]) {
  const s = Math.sin(angle);
  const c = Math.cos(angle);

  return [x, (y * c) - (z * s), (y * s) + (z * c)];
}

function rotateY(angle, [x, y, z]) {
  const s = Math.sin(angle);
  const c = Math.cos(angle);

  return [(x * c) + (z * s), y, (-x * s) + (z * c)];
}

function rotateZ(angle, [x, y, z]) {
  const s = Math.sin(angle);
  const c = Math.cos(angle);

  return [(x * c) - (y * s), (x * s) + (y * c), z];
}

function subtract(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a, b) {
  return [
    (a[1] * b[2]) - (a[2] * b[1]),
    (a[2] * b[0]) - (a[0] * b[2]),
    (a[0] * b[1]) - (a[1] * b[0]),
  ];
}

function normalize(vector) {
  const length = Math.hypot(vector[0], vector[1], vector[2]) || 1;

  return [vector[0] / length, vector[1] / length, vector[2] / length];
}

function shadeFor(triangle) {
  const normal = normalize(cross(
    subtract(triangle[1], triangle[0]),
    subtract(triangle[2], triangle[0]),
  ));
  const light = normalize([-0.35, -0.5, 0.8]);
  const facing = Math.max(0, Math.abs((normal[0] * light[0]) + (normal[1] * light[1]) + (normal[2] * light[2])));
  const shade = 0.45 + (0.55 * facing);

  return [
    Math.round(baseColor[0] * shade),
    Math.round(baseColor[1] * shade),
    Math.round(baseColor[2] * shade),
    255,
  ];
}

function projectForView(view, vertex) {
  if (view === 'top') return [vertex[0], vertex[1], vertex[2]];
  if (view === 'front') return [vertex[0], vertex[2], -vertex[1]];
  if (view === 'right') return [vertex[1], vertex[2], vertex[0]];

  let transformed = rotateZ(-Math.PI / 5, vertex);
  transformed = rotateX(-Math.PI / 3.6, transformed);
  transformed = rotateY(Math.PI / 14, transformed);

  return [transformed[0], transformed[2], transformed[1]];
}

function fitTransform(projectedTriangles) {
  const bounds = [[Infinity, Infinity], [-Infinity, -Infinity]];

  for (const triangle of projectedTriangles) {
    for (const vertex of triangle) {
      bounds[0][0] = Math.min(bounds[0][0], vertex[0]);
      bounds[0][1] = Math.min(bounds[0][1], vertex[1]);
      bounds[1][0] = Math.max(bounds[1][0], vertex[0]);
      bounds[1][1] = Math.max(bounds[1][1], vertex[1]);
    }
  }

  const modelWidth = bounds[1][0] - bounds[0][0];
  const modelHeight = bounds[1][1] - bounds[0][1];
  const scale = Math.min((width - (2 * margin)) / modelWidth, (height - (2 * margin)) / modelHeight);
  const offsetX = (width - (modelWidth * scale)) / 2;
  const offsetY = (height - (modelHeight * scale)) / 2;

  return (vertex) => [
    offsetX + ((vertex[0] - bounds[0][0]) * scale),
    height - (offsetY + ((vertex[1] - bounds[0][1]) * scale)),
    vertex[2],
  ];
}

function setPixel(data, x, y, color) {
  if (x < 0 || x >= width || y < 0 || y >= height) return;

  const index = ((y * width) + x) * 4;
  data[index] = color[0];
  data[index + 1] = color[1];
  data[index + 2] = color[2];
  data[index + 3] = color[3];
}

function blendPixel(data, x, y, color) {
  if (x < 0 || x >= width || y < 0 || y >= height) return;

  const index = ((y * width) + x) * 4;
  const alpha = color[3] / 255;

  data[index] = Math.round((color[0] * alpha) + (data[index] * (1 - alpha)));
  data[index + 1] = Math.round((color[1] * alpha) + (data[index + 1] * (1 - alpha)));
  data[index + 2] = Math.round((color[2] * alpha) + (data[index + 2] * (1 - alpha)));
  data[index + 3] = 255;
}

function edgeFunction(a, b, c) {
  return ((c[0] - a[0]) * (b[1] - a[1])) - ((c[1] - a[1]) * (b[0] - a[0]));
}

function drawTriangle(data, depth, triangle, color) {
  const minX = Math.max(0, Math.floor(Math.min(triangle[0][0], triangle[1][0], triangle[2][0])));
  const maxX = Math.min(width - 1, Math.ceil(Math.max(triangle[0][0], triangle[1][0], triangle[2][0])));
  const minY = Math.max(0, Math.floor(Math.min(triangle[0][1], triangle[1][1], triangle[2][1])));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(triangle[0][1], triangle[1][1], triangle[2][1])));
  const area = edgeFunction(triangle[0], triangle[1], triangle[2]);

  if (Math.abs(area) < 0.001) return;

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const point = [x + 0.5, y + 0.5];
      const w0 = edgeFunction(triangle[1], triangle[2], point) / area;
      const w1 = edgeFunction(triangle[2], triangle[0], point) / area;
      const w2 = edgeFunction(triangle[0], triangle[1], point) / area;

      if (w0 >= -0.0001 && w1 >= -0.0001 && w2 >= -0.0001) {
        const z = (triangle[0][2] * w0) + (triangle[1][2] * w1) + (triangle[2][2] * w2);
        const depthIndex = (y * width) + x;

        if (z >= depth[depthIndex]) {
          depth[depthIndex] = z;
          setPixel(data, x, y, color);
        }
      }
    }
  }
}

function drawLine(data, a, b) {
  let x0 = Math.round(a[0]);
  let y0 = Math.round(a[1]);
  const x1 = Math.round(b[0]);
  const y1 = Math.round(b[1]);
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const stepX = x0 < x1 ? 1 : -1;
  const stepY = y0 < y1 ? 1 : -1;
  let error = dx + dy;

  while (true) {
    blendPixel(data, x0, y0, stroke);
    if (x0 === x1 && y0 === y1) break;
    const error2 = 2 * error;
    if (error2 >= dy) {
      error += dy;
      x0 += stepX;
    }
    if (error2 <= dx) {
      error += dx;
      y0 += stepY;
    }
  }
}

function crc32(buffer) {
  let crc = -1;

  for (const byte of buffer) {
    crc ^= byte;
    for (let index = 0; index < 8; index += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }

  return (crc ^ -1) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type);
  const length = Buffer.alloc(4);
  const crc = Buffer.alloc(4);

  length.writeUInt32BE(data.length, 0);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);

  return Buffer.concat([length, typeBuffer, data, crc]);
}

function writePng(path, rgba) {
  const header = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc((width * 4 + 1) * height);

  for (let y = 0; y < height; y += 1) {
    const rawOffset = y * ((width * 4) + 1);
    raw[rawOffset] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + (y * width * 4), width * 4)
      .copy(raw, rawOffset + 1);
  }

  writeFileSync(path, Buffer.concat([
    header,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]));
}

function renderView(triangles, view, outputPath) {
  const projected = triangles.map((triangle) => triangle.map((vertex) => projectForView(view, vertex)));
  const fit = fitTransform(projected);
  const fitted = projected.map((triangle) => triangle.map((vertex) => fit(vertex)));
  const data = new Uint8ClampedArray(width * height * 4);
  const depth = new Float64Array(width * height);

  depth.fill(-Infinity);

  for (let index = 0; index < data.length; index += 4) {
    data[index] = background[0];
    data[index + 1] = background[1];
    data[index + 2] = background[2];
    data[index + 3] = background[3];
  }

  fitted.forEach((triangle, index) => {
    drawTriangle(data, depth, triangle, shadeFor(projected[index]));
  });
  fitted.forEach((triangle) => {
    drawLine(data, triangle[0], triangle[1]);
    drawLine(data, triangle[1], triangle[2]);
    drawLine(data, triangle[2], triangle[0]);
  });

  writePng(outputPath, data);
}

mkdirSync(outputDir, { recursive: true });

const triangles = readBinaryStl(file);
const name = basename(file, extname(file));
const views = ['iso', 'front', 'right', 'top'];

for (const view of views) {
  const outputPath = join(outputDir, `${name}-${view}.png`);
  renderView(triangles, view, outputPath);
  console.log(`Generated ${outputPath}`);
}

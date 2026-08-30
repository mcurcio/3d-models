#!/usr/bin/env node
import { readFileSync } from 'node:fs';

const file = process.argv[2];

if (!file) {
  console.error('Usage: node scripts/inspect-stl.mjs <file.stl>');
  process.exit(1);
}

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

function vertexKey(vertex) {
  return vertex
    .map((coordinate) => (Math.round(coordinate * 1e5) / 1e5).toFixed(5))
    .join(',');
}

function addEdge(edges, a, b) {
  const keyA = vertexKey(a);
  const keyB = vertexKey(b);
  const key = keyA < keyB ? `${keyA}|${keyB}` : `${keyB}|${keyA}`;

  edges.set(key, (edges.get(key) ?? 0) + 1);
}

const triangles = readBinaryStl(file);
const bounds = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
const edges = new Map();
const vertices = new Set();
let degenerateTriangles = 0;

for (const triangle of triangles) {
  for (const vertex of triangle) {
    vertices.add(vertexKey(vertex));

    for (let axis = 0; axis < 3; axis += 1) {
      bounds[0][axis] = Math.min(bounds[0][axis], vertex[axis]);
      bounds[1][axis] = Math.max(bounds[1][axis], vertex[axis]);
    }
  }

  const [a, b, c] = triangle;
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const cross = [
    (ab[1] * ac[2]) - (ab[2] * ac[1]),
    (ab[2] * ac[0]) - (ab[0] * ac[2]),
    (ab[0] * ac[1]) - (ab[1] * ac[0]),
  ];

  if (Math.hypot(cross[0], cross[1], cross[2]) < 1e-7) {
    degenerateTriangles += 1;
  }

  addEdge(edges, a, b);
  addEdge(edges, b, c);
  addEdge(edges, c, a);
}

const boundaryEdges = [...edges.values()].filter((count) => count === 1).length;
const nonManifoldEdges = [...edges.values()].filter((count) => count > 2).length;
const size = bounds[1].map((max, axis) => max - bounds[0][axis]);

console.log(`file=${file}`);
console.log(`triangles=${triangles.length}`);
console.log(`vertices=${vertices.size}`);
console.log(`bounds.min=${bounds[0].map((n) => n.toFixed(3)).join(', ')}`);
console.log(`bounds.max=${bounds[1].map((n) => n.toFixed(3)).join(', ')}`);
console.log(`bounds.size=${size.map((n) => n.toFixed(3)).join(', ')}`);
console.log(`boundaryEdges=${boundaryEdges}`);
console.log(`nonManifoldEdges=${nonManifoldEdges}`);
console.log(`degenerateTriangles=${degenerateTriangles}`);

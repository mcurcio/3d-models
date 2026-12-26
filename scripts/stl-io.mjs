/** Shared STL reading for the scripts in this folder. */
import { readFileSync } from 'node:fs';

/** Binary STL to an array of triangles, each three [x, y, z] vertices. */
export function readBinaryStl(path) {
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

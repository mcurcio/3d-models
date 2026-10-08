/**
 * SKADIS Test Plate - JSCAD Entry Point
 *
 * A flat test plate with SKADIS mounting hooks for verifying
 * hook dimensions against a real IKEA SKADIS pegboard.
 *
 * To run: Open this file in JSCAD or use the build script
 */

import { SkadisTestPlate } from './src/models/skadis-test-plate.js';

export const main = () => {
  const plate = new SkadisTestPlate({
    width: 160,
    height: 120,
    thickness: 3,
  });

  return plate.render();
};

//
// Parametric side-mounted French cleat hanger
//
// Functional CSG reconstruction; no imported mesh geometry.
//
// Coordinate system:
//   X = side thickness / screw direction
//   Y = cleat projection/depth
//   Z = vertical height/length
//
// Design intent:
//   - One picture-frame-mounted side cleat
//   - Screws enter laterally through X into the frame side wall
//   - Angled French-cleat face mates with a separate wall cleat
//   - Printable as a single part
//

$fn = 72;

// ------------------------------------------------------------
// Primary tunable dimensions
// ------------------------------------------------------------

cleat_height = 130; // Overall vertical length in Z
side_thickness = 20; // Overall part thickness in X / screw direction

back_plate_depth = 10; // Main plate depth toward negative Y
tooth_projection = 10; // French-cleat tooth projection toward positive Y
tooth_height = 36; // Vertical height occupied by upper cleat tooth

cleat_angle = 45; // Mating face angle, degrees from horizontal
fit_tolerance = 0.20; // Clearance added to mating/hole dimensions

// Optional small edge cleanup
edge_chamfer = 0; // Set >0 only if you want global-ish bevel helpers added manually
boolean_overlap = 0.01; // Small overlap to keep face-joined solids as one printable volume

// ------------------------------------------------------------
// Screw-hole tuning
// ------------------------------------------------------------

screw_hole_count = 4; // Number of lateral screw holes
screw_hole_diameter = 4.0 + fit_tolerance; // Through-hole diameter
screw_head_diameter = 8.5 + fit_tolerance; // Outer chamfer/counterbore diameter
screw_head_floor_dia = 6.2 + fit_tolerance; // Inner flat pocket diameter under chamfer

screw_head_recess_depth = 3.0; // Total depth of head recess from side face
screw_head_chamfer_depth = 1.2; // Tapered/chamfered entry depth

// Hole centers, measured in Z from bottom.
// STL approximation: 22, 54, 86, 118 mm.
screw_z_start = 22;
screw_z_spacing = 32;

// Hole Y center through the middle of the side plate.
screw_y = -back_plate_depth / 2;

// Which X face receives the screw heads.
// "right" = +X face
// "left"  = X=0 face
screw_head_side = "right";

// Screw holes through the perpendicular extension face.
extension_screw_hole_count = 4;
extension_screw_x_start = screw_z_start;
extension_screw_x_spacing = screw_z_spacing;
extension_screw_y = -back_plate_depth / 2;

// Which Z face receives the screw heads.
// "top"    = Z=side_thickness face
// "bottom" = Z=0 face
extension_screw_head_side = "top";

// ------------------------------------------------------------
// Derived geometry
// ------------------------------------------------------------

tooth_drop = tooth_projection * tan(cleat_angle);
tooth_lower_z = cleat_height - tooth_height;
tooth_inner_z = tooth_lower_z + tooth_drop;

// ------------------------------------------------------------
// Helpers
// ------------------------------------------------------------

module yz_prism(points, thickness) {
  n = len(points);

  polyhedron(
    points=concat(
      [for (p = points) [0, p[0], p[1]]],
      [for (p = points) [thickness, p[0], p[1]]]
    ),
    faces=concat(
      [[for (i = [n - 1:-1:0]) i]],
      [[for (i = [0:n - 1]) i + n]],
      [
        for (i = [0:n - 1]) [
          i,
          (i + 1) % n,
          ( (i + 1) % n) + n,
          i + n,
        ],
      ]
    ),
    convexity=10
  );
}

module x_cylinder(d, length, center_x, y, z) {
  translate([center_x, y, z])
    rotate([0, 90, 0])
      cylinder(d=d, h=length, center=true);
}

module z_cylinder(d, length, x, y, center_z) {
  translate([x, y, center_z])
    cylinder(d=d, h=length, center=true);
}

// ------------------------------------------------------------
// Body
// ------------------------------------------------------------

module perpendicular_cleat_extension() {
  // Simple rectangular block extending perpendicularly from the inner face of the side plate.
  // This can be used to glue or fasten the cleat to the frame side wall, if desired.

  translate([0, -back_plate_depth, 0])
    cube(
      [
        cleat_height,
        back_plate_depth,
        side_thickness,
      ]
    );
}

module side_cleat_body() {
  // Y/Z side profile:
  //
  //   negative Y: flat side plate that sits against / inside the frame side wall
  //   positive Y: projecting French-cleat tooth
  //
  // The angled mating face runs from:
  //   [Y=0, Z=tooth_inner_z]
  // to:
  //   [Y=tooth_projection, Z=tooth_lower_z]
  //
  profile = [
    [-back_plate_depth, 0],
    [0, 0],
    [0, tooth_inner_z],
    [tooth_projection, tooth_lower_z],
    [tooth_projection, cleat_height],
    [-back_plate_depth, cleat_height],
  ];

  union() {
    yz_prism(profile, side_thickness);
    perpendicular_cleat_extension();
  }
}

// ------------------------------------------------------------
// Lateral screw holes with chamfered screw-head recess
// ------------------------------------------------------------

module lateral_screw_hole(y, z) {
  // Main through-hole through X.
  x_cylinder(
    d=screw_hole_diameter,
    length=side_thickness + 2,
    center_x=side_thickness / 2,
    y=y,
    z=z
  );

  if (screw_head_recess_depth > 0) {
    recess_from_right = screw_head_side == "right";

    flat_depth = max(0, screw_head_recess_depth - screw_head_chamfer_depth);

    // Cylindrical flat-bottom pocket below the chamfer.
    if (flat_depth > 0) {
      flat_center_x =
        recess_from_right ? side_thickness - screw_head_chamfer_depth - flat_depth / 2
        : screw_head_chamfer_depth + flat_depth / 2;

      x_cylinder(
        d=screw_head_floor_dia,
        length=flat_depth + 0.2,
        center_x=flat_center_x,
        y=y,
        z=z
      );
    }

    // Chamfered / countersunk entry at the side face.
    chamfer_center_x =
      recess_from_right ? side_thickness - screw_head_chamfer_depth / 2
      : screw_head_chamfer_depth / 2;

    translate([chamfer_center_x, y, z])
      rotate([0, 90, 0])
        cylinder(
          h=screw_head_chamfer_depth + 0.2,
          d1=recess_from_right ? screw_head_floor_dia : screw_head_diameter,
          d2=recess_from_right ? screw_head_diameter : screw_head_floor_dia,
          center=true
        );
  }
}

module perpendicular_extension_screw_hole(x, y) {
  // Main through-hole through Z, normal to the perpendicular extension face.
  z_cylinder(
    d=screw_hole_diameter,
    length=side_thickness + 2,
    x=x,
    y=y,
    center_z=side_thickness / 2
  );

  if (screw_head_recess_depth > 0) {
    recess_from_top = extension_screw_head_side == "top";

    flat_depth = max(0, screw_head_recess_depth - screw_head_chamfer_depth);

    // Cylindrical flat-bottom pocket below the chamfer.
    if (flat_depth > 0) {
      flat_center_z =
        recess_from_top ? side_thickness - screw_head_chamfer_depth - flat_depth / 2
        : screw_head_chamfer_depth + flat_depth / 2;

      z_cylinder(
        d=screw_head_floor_dia,
        length=flat_depth + 0.2,
        x=x,
        y=y,
        center_z=flat_center_z
      );
    }

    // Chamfered / countersunk entry at the extension face.
    chamfer_center_z =
      recess_from_top ? side_thickness - screw_head_chamfer_depth / 2
      : screw_head_chamfer_depth / 2;

    translate([x, y, chamfer_center_z])
      cylinder(
        h=screw_head_chamfer_depth + 0.2,
        d1=recess_from_top ? screw_head_floor_dia : screw_head_diameter,
        d2=recess_from_top ? screw_head_diameter : screw_head_floor_dia,
        center=true
      );
  }
}

// ------------------------------------------------------------
// Final part
// ------------------------------------------------------------

module side_mounted_french_cleat() {
  difference() {
    side_cleat_body();

    for (i = [0:screw_hole_count - 1]) {
      lateral_screw_hole(
        y=screw_y,
        z=screw_z_start + i * screw_z_spacing
      );
    }

    for (i = [0:extension_screw_hole_count - 1]) {
      perpendicular_extension_screw_hole(
        x=extension_screw_x_start + i * extension_screw_x_spacing,
        y=extension_screw_y
      );
    }
  }
}

side_mounted_french_cleat();

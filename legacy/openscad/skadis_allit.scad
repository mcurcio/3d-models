// ============================================================
// Allit-friendly SKÅDIS tray (OpenSCAD)
// Full copy/paste.
// Key change: guides are generated without "quadrant" logic.
// We create an annulus then intersect it with the bin-corner's
// "inside square" so it always produces the interior quarter-rail.
// ============================================================

$fn = 100;
$preview = true;

// ---------------- Allit-fit parameters ----------------
allit_cols      = 3;
allit_rows      = 2;
allit_pitch     = 54;
edge_clearance  = 1.0;

// ---------------- Feet / guides ----------------
foot_od                 = 8.5;
desired_foot_outer_edge = 45.1;     // outer-edge to outer-edge between two feet
foot_clearance          = 0.20;     // radial clearance
guide_height            = 0.70;     // < 1mm
guide_track             = 0.90;     // ring thickness

// ---------------- Tray geometry parameters ----------------
rear_wall_height  = 20;
side_wall_height  = 10;
front_wall_height = 10;

wall_thickness = 2.8;
corner_radius  = 4;

// ---------------- Tilt + wedge robustness ----------------
tilt_angle_deg         = -15;
rear_profile_slab_eps  = 0.6;
wedge_clip_extra_y     = 0.6;

// ---------------- Hooks ----------------
additional_supports = false;

// Print orientation
print_flat_base = true;

// Debug: below-bed overlay (visual)
debug_below_bed   = true;
fail_on_below_bed = false;

// Hook geometry constants
hook_contact_span = 4.3;
hook_corner_r     = 1;
hook_touch_eps    = 0.02;

// ---------------- Derived spans ----------------
span_w = allit_cols * allit_pitch + 2 * edge_clearance;
span_d = allit_rows * allit_pitch + 2 * edge_clearance;

container_width  = span_w + wall_thickness + 2 * corner_radius;
container_depth  = span_d + wall_thickness + 2 * corner_radius;
container_height = rear_wall_height;

adjusted_width  = container_width  - 2 * corner_radius;
adjusted_depth  = container_depth  - 2 * corner_radius;
adjusted_height = container_height - 2 * corner_radius;

// ---------------- Validation ----------------
assert(allit_cols >= 1 && allit_cols <= 8, "allit_cols out of range");
assert(allit_rows >= 1 && allit_rows <= 8, "allit_rows out of range");
assert(allit_pitch > 0, "allit_pitch must be > 0");
assert(edge_clearance >= 0, "edge_clearance must be >= 0");
assert(foot_od > 0 && foot_clearance >= 0, "foot params invalid");
assert(guide_height > 0 && guide_height < 1.0, "guide_height should be < 1mm");
assert(guide_track > 0, "guide_track must be > 0");
assert(rear_wall_height > 0, "rear_wall_height must be > 0");
assert(side_wall_height > 0 && side_wall_height <= rear_wall_height, "side_wall_height out of range");
assert(front_wall_height > 0 && front_wall_height <= rear_wall_height, "front_wall_height out of range");
assert(adjusted_width > 2*wall_thickness && adjusted_depth > 2*wall_thickness, "tray too small");
assert(adjusted_height > 0, "rear_wall_height too small for corner_radius");

// ============================================================
// Hooks
// ============================================================
module create_hook(include_support) {
    translate([-2.5, -1, -4])
    minkowski() {
        cube([10 - 2 * hook_corner_r, 4 - 2 * hook_corner_r, 4 - 2 * hook_corner_r]);
        sphere(r = hook_corner_r);
    }

    translate([4, -1, -12])
    minkowski() {
        cube([4 - 2 * hook_corner_r, 4 - 2 * hook_corner_r, 12 - 2 * hook_corner_r]);
        sphere(r = hook_corner_r);
    }

    if (include_support && container_height >= 50) {
        translate([-2.5, -1, -44])
        minkowski() {
            cube([10 - 2 * hook_corner_r, 4 - 2 * hook_corner_r, 4 - 2 * hook_corner_r]);
            sphere(r = hook_corner_r);
        }

        translate([4, -1, -52])
        minkowski() {
            cube([4 - 2 * hook_corner_r, 4 - 2 * hook_corner_r, 12 - 2 * hook_corner_r]);
            sphere(r = hook_corner_r);
        }
    }
}

module generate_hooks() {
    skadis_pitch_x   = 40;
    skadis_step_z    = 20;
    skadis_offset_x  = 20;

    z_top = container_height - hook_contact_span / 2;

    hook_downreach = 15.15;
    max_r = floor((z_top - hook_downreach) / skadis_step_z);
    rows = max(0, max_r) + 1;

    hook_attach_y = -2.5 - hook_touch_eps;

    for (r = [0 : rows - 1]) {
        z = z_top - r * skadis_step_z;
        x_shift = (r % 2) * skadis_offset_x;

        n = ceil(container_width / skadis_pitch_x) + 1;
        row_offset = (container_width - skadis_pitch_x * (n - 1)) / 2;

        for (k = [0 : n - 1]) {
            x = k * skadis_pitch_x + row_offset + x_shift;
            if (x >= 5 && x <= container_width - 5) {
                translate([x, hook_attach_y, z])
                rotate([0, 0, -90])
                create_hook(additional_supports);
            }
        }
    }
}

// ============================================================
// Rounded container geometry
// ============================================================
module rounded_corner(width, depth, height, radius) {
    cylinder(h = radius, r = radius);
    translate([0, 0, height + radius]) cylinder(h = radius, r = radius);
    translate([0, 0, radius])
    hull() {
        sphere(r = radius);
        translate([0, 0, height]) sphere(r = radius);
    }
}

module solid_container(width, depth, height) {
    translate([corner_radius, corner_radius, 0])
    hull() {
        translate([0, 0, 0])           rounded_corner(width, depth, height, corner_radius);
        translate([width, 0, 0])       rounded_corner(width, depth, height, corner_radius);
        translate([width, depth, 0])   rounded_corner(width, depth, height, corner_radius);
        translate([0, depth, 0])       rounded_corner(width, depth, height, corner_radius);
    }
}

module standard_container(width, depth, height) {
    difference() {
        solid_container(width, depth, height);
        translate([wall_thickness / 2, wall_thickness / 2, wall_thickness / 2])
        solid_container(width - wall_thickness, depth - wall_thickness, height + wall_thickness);
    }
}

// ============================================================
// Wall height trimming
// ============================================================
function rear_keep_depth()  = corner_radius + wall_thickness + 0.01;
function front_keep_depth() = corner_radius + wall_thickness + 0.01;

module trim_wall_heights() {
  if (side_wall_height < container_height) {
    translate([-1, rear_keep_depth(), side_wall_height])
      cube([container_width + 2,
            max(0.01, container_depth - rear_keep_depth() - front_keep_depth()),
            container_height * 3]);
  }

  if (front_wall_height < container_height) {
    translate([-1, container_depth - front_keep_depth(), front_wall_height])
      cube([container_width + 2,
            front_keep_depth() + 2,
            container_height * 3]);
  }
}

// ============================================================
// Allit guides: per-cell corner rails, robust (no quadrant flips)
// ============================================================
guide_radius = (foot_od/2) + foot_clearance;

// desired center spacing between feet along an axis
desired_foot_center_spacing = desired_foot_outer_edge + foot_od;

// inset from bin corner to foot center
foot_inset = (allit_pitch - desired_foot_center_spacing) / 2;
assert(foot_inset >= 0, "desired foot spacing exceeds allit_pitch; adjust allit_pitch or desired_foot_outer_edge");

// Anchor grid to straight-wall interior (stable vs rounded hull)
function grid_origin_x() = corner_radius + wall_thickness/2 + edge_clearance;
function grid_origin_y() = corner_radius + wall_thickness/2 + edge_clearance;
function cavity_z0()     = wall_thickness/2;

// Fit sanity
assert(grid_origin_x() + allit_cols*allit_pitch <= container_width  - (corner_radius + wall_thickness/2 + edge_clearance) + 0.01,
       "Grid does not fit in X; adjust edge_clearance / cols / pitch");
assert(grid_origin_y() + allit_rows*allit_pitch <= container_depth - (corner_radius + wall_thickness/2 + edge_clearance) + 0.01,
       "Grid does not fit in Y; adjust edge_clearance / rows / pitch");

// Annulus where `R` is the *inner* (clearance) radius around the foot, and
// `t` is the radial thickness that extends *outward* from the foot.
module annulus_2d(R, t) {
  difference() {
    circle(r = R + t);
    circle(r = R);
  }
}

// corner_id: 0=SW, 1=SE, 2=NW, 3=NE
// We intersect the annulus with the "inside square" of that corner, so the
// resulting quarter-rail ALWAYS lives inside the cell and can't disappear.
module annulus_cell_corner_quarter_2d(R, t, corner_id) {
  Ro = R + t;
  intersection() {
    annulus_2d(R, t);
    // Clip so the quarter-rail points into the cell (toward the cell center),
    // not out toward the cell corner.
    if (corner_id == 0)                 translate([-Ro, -Ro]) square([Ro, Ro], center=false); // SW -> -x,-y
    else if (corner_id == 1)            translate([0, -Ro]) square([Ro, Ro], center=false);   // SE -> +x,-y
    else if (corner_id == 2)            translate([-Ro, 0]) square([Ro, Ro], center=false);   // NW -> -x,+y
    else                                square([Ro, Ro], center=false);                       // NE -> +x,+y
  }
}

// If feet are very close to the per-cell edges (small `foot_inset`), clipping guides
// to the cell rectangle can remove the entire quarter segment for "outward" quadrants.
// Disable cell clipping so the guides still render and can straddle seams.
clip_guides_to_cell = false;

module place_corner_quarter_in_cell(cx, cy, corner_id, R, t, h, x1, x2, y1, y2) {
  // Optionally clip to the cell rectangle so nothing bleeds across seams.
  if ((x2 > x1) && (y2 > y1)) {
    translate([0, 0, cavity_z0()])
      linear_extrude(height = h)
        (clip_guides_to_cell
          ? intersection() {
              translate([cx, cy]) annulus_cell_corner_quarter_2d(R, t, corner_id);
              translate([x1, y1]) square([x2 - x1, y2 - y1], center=false);
            }
          : translate([cx, cy]) annulus_cell_corner_quarter_2d(R, t, corner_id));
  }
}

module create_allit_guides() {
  for (c = [0 : allit_cols - 1]) {
    for (r = [0 : allit_rows - 1]) {
      x1 = grid_origin_x() + c * allit_pitch;
      x2 = x1 + allit_pitch;
      y1 = grid_origin_y() + r * allit_pitch;
      y2 = y1 + allit_pitch;

      // Foot centers near each bin corner
      // SW corner of cell
      place_corner_quarter_in_cell(x1 + foot_inset, y1 + foot_inset, 0,
                                   guide_radius, guide_track, guide_height,
                                   x1, x2, y1, y2);

      // SE corner
      place_corner_quarter_in_cell(x2 - foot_inset, y1 + foot_inset, 1,
                                   guide_radius, guide_track, guide_height,
                                   x1, x2, y1, y2);

      // NW corner
      place_corner_quarter_in_cell(x1 + foot_inset, y2 - foot_inset, 2,
                                   guide_radius, guide_track, guide_height,
                                   x1, x2, y1, y2);

      // NE corner
      place_corner_quarter_in_cell(x2 - foot_inset, y2 - foot_inset, 3,
                                   guide_radius, guide_track, guide_height,
                                   x1, x2, y1, y2);
    }
  }
}

// ============================================================
// Tray solids (local)
// ============================================================
module tray_shell_local() {
  difference() {
    standard_container(adjusted_width, adjusted_depth, adjusted_height);
    trim_wall_heights();
  }
}

module tray_body_local() {
  tray_shell_local();
  create_allit_guides();
}

module inner_cavity_local() {
  translate([wall_thickness / 2, wall_thickness / 2, wall_thickness / 2])
    solid_container(adjusted_width - wall_thickness,
                    adjusted_depth - wall_thickness,
                    adjusted_height + wall_thickness);
}

// ============================================================
// Tilt + translate so closest point of tilted rear wall touches y=0
// ============================================================
function tilt_y_shift(angle_deg) =
  (sin(angle_deg) > 0) ? (container_height * sin(angle_deg)) : 0;

module tilt_box(angle_deg) {
  translate([0, tilt_y_shift(angle_deg), 0])
    rotate([angle_deg, 0, 0])
      children();
}

// ============================================================
// Rear-face outline mask
// ============================================================
module outer_solid_local() {
  solid_container(adjusted_width, adjusted_depth, adjusted_height);
}

module outer_rear_slab_local(eps) {
  intersection() {
    outer_solid_local();
    translate([-1, -1, -corner_radius-2])
      cube([container_width + 2, eps + 2, container_height + 2*corner_radius + 4]);
  }
}

module outline_xz_2d() {
  projection(cut=true)
    rotate([90, 0, 0])
      children();
}

module rear_face_profile_2d() {
  outline_xz_2d() outer_rear_slab_local(rear_profile_slab_eps);
}

module rear_face_profile_2d_scaled(angle_deg) {
  scale([1, cos(abs(angle_deg))])
    rear_face_profile_2d();
}

module rear_face_mask_y_from(y_start, depth_y, angle_deg) {
  translate([0, y_start, 0])
    rotate([-90, 0, 0])
      linear_extrude(height = depth_y)
        rear_face_profile_2d_scaled(angle_deg);
}

// ============================================================
// Gap fill wedge
// ============================================================
function wedge_depth(angle_deg) = container_height * abs(sin(angle_deg));
function wedge_zcap(angle_deg)  = container_height * cos(abs(angle_deg));

module wedge_prism_raw(angle_deg) {
  d  = wedge_depth(angle_deg);
  zc = wedge_zcap(angle_deg);
  W  = container_width;

  if (d > 0.001 && zc > 0.001) {
    if (angle_deg > 0) {
      polyhedron(
        points = [
          [0, 0, 0], [0, d, 0], [0, 0, zc],
          [W, 0, 0], [W, d, 0], [W, 0, zc]
        ],
        faces = [
          [0, 2, 1],
          [3, 4, 5],
          [0, 1, 4, 3],
          [0, 3, 5, 2],
          [1, 2, 5, 4]
        ]
      );
    } else if (angle_deg < 0) {
      polyhedron(
        points = [
          [0, 0, 0], [0, 0, zc], [0, d, zc],
          [W, 0, 0], [W, 0, zc], [W, d, zc]
        ],
        faces = [
          [0, 2, 1],
          [3, 4, 5],
          [0, 1, 4, 3],
          [1, 2, 5, 4],
          [0, 3, 5, 2]
        ]
      );
    }
  }
}

module rear_gap_wedge_minus_cavity(angle_deg) {
  d = wedge_depth(angle_deg);
  if (d > 0.001) {
    difference() {
      intersection() {
        wedge_prism_raw(angle_deg);
        rear_face_mask_y_from(0, d + wedge_clip_extra_y, angle_deg);
      }
      tilt_box(angle_deg) inner_cavity_local();
    }
  }
}

// ============================================================
// Assembly in "in-use" coordinates
// ============================================================
module assembly_in_use() {
  if (tilt_angle_deg == 0) tray_body_local();
  else                      tilt_box(tilt_angle_deg) tray_body_local();

  rear_gap_wedge_minus_cavity(tilt_angle_deg);
  generate_hooks();
}

// ============================================================
// PRINT ORIENTATION
// ============================================================
module printable() {
  if (print_flat_base && tilt_angle_deg != 0) rotate([-tilt_angle_deg, 0, 0]) children();
  else children();
}

// ============================================================
// Debug overlay: highlight geometry below Z=0
// ============================================================
module highlight_below_bed() {
  children();
  if (debug_below_bed) {
    color([1,0,0,0.8])
      intersection() {
        children();
        translate([-10000, -10000, -10000]) cube([20000, 20000, 10000]);
      }
  }
  if (fail_on_below_bed) {
    assert(false, "Below-bed geometry check is visual-only; ensure red overlay is empty before enabling fail_on_below_bed.");
  }
}

// ------------------------------------------------------------
// Final output
// ------------------------------------------------------------
translate([-container_width/2, 0, 0])
highlight_below_bed()
printable()
assembly_in_use();

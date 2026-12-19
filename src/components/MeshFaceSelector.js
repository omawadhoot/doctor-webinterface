import * as THREE from 'three';

/**
 * Point-in-Polygon (Jordan Curve ray-crossing algorithm).
 * Tests if point [px, py] is inside 2D polygon polyPoints (array of [x, y] or {x, y}).
 */
export function pointInPolygon2D(px, py, polyPoints) {
  let inside = false;
  const n = polyPoints.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const pi = polyPoints[i];
    const pj = polyPoints[j];
    const xi = pi.x !== undefined ? pi.x : pi[0];
    const yi = pi.y !== undefined ? pi.y : pi[1];
    const xj = pj.x !== undefined ? pj.x : pj[0];
    const yj = pj.y !== undefined ? pj.y : pj[1];

    const intersect = ((yi > py) !== (yj > py)) &&
      (px < (xj - xi) * (py - yi) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Universal Indexed & Non-Indexed Triangle Extraction Helper.
 * Returns [v0Index, v1Index, v2Index] for triangle i.
 */
export function getTriangleIndices(geometry, triIndex) {
  const base = triIndex * 3;
  if (geometry.index) {
    return [
      geometry.index.getX(base),
      geometry.index.getX(base + 1),
      geometry.index.getX(base + 2)
    ];
  }
  return [base, base + 1, base + 2];
}

/**
 * Extracts all front-facing surface triangle indices of organMesh that fall
 * inside the 2D closed loop drawn on screen.
 * 
 * Implements Two-Tier Spatial Acceleration in Unified Organ Local Object Space:
 * - Tier 1: Local Stroke Bounding Box with scale-aware dynamic padding (culls >95% in local units).
 * - Backface Culling: Evaluated in world space with deterministic inverted DICOM normal compensation.
 * - Tier 2: 2D Screen Bounding Box pre-filter before Jordan Curve evaluation.
 * 
 * @param {THREE.Mesh} organMesh
 * @param {THREE.Vector3[]} localStrokePoints - 3D local coordinates of the drawn loop
 * @param {Array<{x: number, y: number}|[number, number]>} screenPoints - 2D canvas-relative pixel coordinates
 * @param {THREE.Camera} camera
 * @param {HTMLElement} domElement
 * @returns {number[]} array of selected triangle indices
 */
export function extractEnclosedFaces(organMesh, localStrokePoints, screenPoints, camera, domElement) {
  if (!organMesh || !organMesh.geometry || !screenPoints || screenPoints.length < 3) {
    return [];
  }

  const geometry = organMesh.geometry;
  const posAttr = geometry.attributes.position;
  if (!posAttr) return [];

  const isIndexed = geometry.index !== null;
  const totalFaces = isIndexed ? geometry.index.count / 3 : posAttr.count / 3;

  const rect = domElement.getBoundingClientRect();
  const canvasWidth = rect.width;
  const canvasHeight = rect.height;

  // ------------------------------------------------------------
  // STEP 1: Compute 2D Canvas-Space Bounding Box of the drawn loop
  // ------------------------------------------------------------
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < screenPoints.length; i++) {
    const p = screenPoints[i];
    const px = p.x !== undefined ? p.x : p[0];
    const py = p.y !== undefined ? p.y : p[1];
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }

  organMesh.updateMatrixWorld(true);
  const worldMatrix = organMesh.matrixWorld;
  const matrixIsInverted = worldMatrix.determinant() < 0;

  // ------------------------------------------------------------
  // STEP 2: Unified Organ Local Object Space Bounding Box with Scale-Aware Padding
  // ------------------------------------------------------------
  const localStrokeBox = new THREE.Box3();
  if (localStrokePoints && localStrokePoints.length > 0) {
    localStrokeBox.setFromPoints(localStrokePoints);
  } else {
    return [];
  }

  // Dynamic Scale-Aware Padding:
  // Models scaled down (e.g. 0.0014) need proportionally larger local-space padding
  // to avoid small-loop dropout on tight clinical annotations.
  const localScale = new THREE.Vector3().setFromMatrixScale(worldMatrix);
  const maxScaleDimension = Math.max(localScale.x, localScale.y, localScale.z);
  const dynamicPadding = 0.015 / (maxScaleDimension || 1);
  localStrokeBox.expandByScalar(dynamicPadding);

  // Pre-allocated scratch vectors to prevent runtime GC frame-rate stutter
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const centroidLocal = new THREE.Vector3();
  const centroidWorld = new THREE.Vector3();
  const centroidScreen = new THREE.Vector3();
  const faceNormal = new THREE.Vector3();
  const camDirection = new THREE.Vector3();
  const edgeAB = new THREE.Vector3();
  const edgeCB = new THREE.Vector3();

  const faceIndices = [];

  // ------------------------------------------------------------
  // STEP 3: Triangle Filtering Loop
  // ------------------------------------------------------------
  for (let triIdx = 0; triIdx < totalFaces; triIdx++) {
    const [i0, i1, i2] = getTriangleIndices(geometry, triIdx);

    vA.fromBufferAttribute(posAttr, i0);
    vB.fromBufferAttribute(posAttr, i1);
    vC.fromBufferAttribute(posAttr, i2);

    // Calculate Local Centroid
    centroidLocal.set(
      (vA.x + vB.x + vC.x) * 0.3333333,
      (vA.y + vB.y + vC.y) * 0.3333333,
      (vA.z + vB.z + vC.z) * 0.3333333
    );

    // TIER 1 PRE-FILTER: Local object space bounding box (culls >95% in local units)
    if (!localStrokeBox.containsPoint(centroidLocal)) continue;

    // Transform vertices and centroid to world space for camera view checks
    centroidWorld.copy(centroidLocal).applyMatrix4(worldMatrix);
    vA.applyMatrix4(worldMatrix);
    vB.applyMatrix4(worldMatrix);
    vC.applyMatrix4(worldMatrix);

    // Back-face culling with deterministic inverted DICOM compensation
    edgeCB.subVectors(vC, vB);
    edgeAB.subVectors(vA, vB);
    faceNormal.crossVectors(edgeCB, edgeAB).normalize();

    if (matrixIsInverted || organMesh.userData?.isInvertedDICOM) {
      faceNormal.negate();
    }

    camDirection.subVectors(centroidWorld, camera.position).normalize();
    if (faceNormal.dot(camDirection) >= 0) continue; // Cull faces pointing away from camera

    // TIER 2 PRE-FILTER: Project passing candidates to canvas pixel space
    centroidScreen.copy(centroidWorld).project(camera);
    const pixelX = (centroidScreen.x * 0.5 + 0.5) * canvasWidth;
    const pixelY = (-(centroidScreen.y * 0.5) + 0.5) * canvasHeight;

    if (pixelX < minX || pixelX > maxX || pixelY < minY || pixelY > maxY) continue;

    // Final Jordan Curve Point-in-Polygon validation
    if (pointInPolygon2D(pixelX, pixelY, screenPoints)) {
      faceIndices.push(triIdx);
    }
  }

  return faceIndices;
}

/**
 * Constructs a Zero-Alloc Blender-Style Surface Patch Mesh.
 * 
 * Shares organMesh's geometry attributes.position and attributes.normal directly.
 * Only generates a compact index buffer for the selected faces and a line index buffer
 * for the wireframe facet edges.
 * 
 * @param {THREE.Mesh} organMesh
 * @param {number[]} faceIndices - array of triangle indices to highlight
 * @param {number} colorHex - e.g. 0xf97316 (orange), 0x3b82f6 (blue), 0x10b981 (emerald)
 * @param {Object} [userData={}] - ticket metadata
 * @returns {Object|null} - { patchGroup, patchMesh, wireMesh, faceIndices }
 */
export function createSurfacePatchMesh(organMesh, faceIndices, colorHex = 0xf97316, userData = {}) {
  if (!organMesh || !organMesh.geometry || !faceIndices || faceIndices.length === 0) {
    return null;
  }

  const parentGeometry = organMesh.geometry;

  // Build triangle index array for selected faces
  const triIndices = [];
  // Build wireframe edge index array (3 segments = 6 indices per triangle)
  const edgeIndices = [];

  for (let i = 0; i < faceIndices.length; i++) {
    const triIdx = faceIndices[i];
    const [i0, i1, i2] = getTriangleIndices(parentGeometry, triIdx);

    triIndices.push(i0, i1, i2);
    edgeIndices.push(i0, i1, i1, i2, i2, i0);
  }

  // ------------------------------------------------------------
  // ZERO-ALLOC SUB-MESH: Shared Buffers
  // ------------------------------------------------------------
  const patchGeometry = new THREE.BufferGeometry();
  // Directly share parent organ's vertex position and normal buffers!
  patchGeometry.setAttribute('position', parentGeometry.attributes.position);
  if (parentGeometry.attributes.normal) {
    patchGeometry.setAttribute('normal', parentGeometry.attributes.normal);
  }
  if (parentGeometry.attributes.uv) {
    patchGeometry.setAttribute('uv', parentGeometry.attributes.uv);
  }

  // Index buffer with Uint16Array (or Uint32Array if >65535 vertices)
  const isLarge = parentGeometry.attributes.position.count > 65535;
  patchGeometry.setIndex(
    new THREE.BufferAttribute(
      isLarge ? new Uint32Array(triIndices) : new Uint16Array(triIndices),
      1
    )
  );

  // 1. Solid Tinted Surface Face Highlight (Blender Edit Mode face fill)
  const patchMaterial = new THREE.MeshStandardMaterial({
    color:               new THREE.Color(colorHex),
    roughness:           0.4,
    metalness:           0.1,
    transparent:         true,
    opacity:             0.55,
    side:                THREE.DoubleSide,
    depthTest:           true,
    depthWrite:          false,
    polygonOffset:       true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits:  -4,
  });

  const patchMesh = new THREE.Mesh(patchGeometry, patchMaterial);
  patchMesh.name = 'roi_surface_patch';
  patchMesh.renderOrder = 998;
  patchMesh.userData = {
    type: 'surface_patch',
    faceIndices,
    ...userData
  };

  // 2. Wireframe Facet Grid Overlay (Blender Edit Mode edge lines)
  const wireGeometry = new THREE.BufferGeometry();
  wireGeometry.setAttribute('position', parentGeometry.attributes.position);
  wireGeometry.setIndex(
    new THREE.BufferAttribute(
      isLarge ? new Uint32Array(edgeIndices) : new Uint16Array(edgeIndices),
      1
    )
  );

  const wireMaterial = new THREE.LineBasicMaterial({
    color:               new THREE.Color(colorHex).multiplyScalar(1.4), // Slightly brighter for crisp facet lines
    transparent:         true,
    opacity:             0.85,
    depthTest:           true,
    depthWrite:          false,
    polygonOffset:       true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits:  -5,
    side:                THREE.DoubleSide,
  });

  const wireMesh = new THREE.LineSegments(wireGeometry, wireMaterial);
  wireMesh.name = 'roi_patch_wireframe';
  wireMesh.renderOrder = 999;
  wireMesh.raycast = () => {}; // Never intercept raycasts on thin wire lines

  const patchGroup = new THREE.Group();
  patchGroup.name = 'roi_patch_group';
  patchGroup.add(patchMesh);
  patchGroup.add(wireMesh);

  return {
    patchGroup,
    patchMesh,
    wireMesh,
    faceIndices
  };
}

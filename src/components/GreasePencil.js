/**
 * GreasePencil.js
 *
 * Production-grade 3D stroke drawing engine for the Doctor Web medical viewer.
 * Uses Three.js native Line2 / LineGeometry / LineMaterial (no third-party deps).
 *
 * Architecture inspired by Penzil surface-projection approach, adapted for
 * organ-mesh-anchored medical annotation with Firestore serialization.
 */

import * as THREE from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { extractEnclosedFaces, createSurfacePatchMesh } from './MeshFaceSelector';

// ─────────────────────────────────────────────────────────────────────────────
// StrokeSession — represents one in-progress or completed stroke
// ─────────────────────────────────────────────────────────────────────────────
export class StrokeSession {
  /**
   * @param {number}        colorHex   - e.g. 0xf97316 for Pain/Orange
   * @param {number}        widthPx    - fixed screen-space line width in pixels
   * @param {THREE.Vector2} resolution - canvas pixel dimensions for LineMaterial
   */
  constructor(colorHex, widthPx, resolution) {
    this.colorHex     = colorHex;
    this.widthPx      = widthPx;
    this.localPoints  = []; // Vector3[] in organ local space (used for serialization)
    this.bufferPoints = []; // world-space rolling window for Penzil-style smoothing
    this.screenPoints = []; // [screenX, screenY][] for Point-in-Polygon testing

    this.geometry = new LineGeometry();

    this.material = new LineMaterial({
      color:               new THREE.Color(colorHex),
      linewidth:           widthPx,
      resolution:          resolution.clone(),
      depthTest:           false,      // Always 100% visible while drawing across curved organ surfaces
      depthWrite:          false,      // Strokes don't block each other
      transparent:         true,
      opacity:             0.95,
      alphaToCoverage:     true,       // Smooth anti-aliased ribbon edges
    });

    this.mesh = new Line2(this.geometry, this.material);
    this.mesh.renderOrder   = 999;     // Always on top of solid meshes
    this.mesh.frustumCulled = false;   // Never culled when partially off-screen
  }

  /**
   * Updates the Line2 ribbon geometry.
   * Densely sampled shrinkwrap raycast points hug the physical surface topology.
   * 
   * CRITICAL THREE.JS INSTANCING FIX:
   * LineGeometry is an InstancedBufferGeometry. WebGLRenderer caches VAO bindings and
   * geometry._maxInstanceCount on the very first rendered frame. If you attempt to update
   * the same geometry in-place, Three.js clamps instance rendering to the initial 1-segment size!
   * Creating a fresh LineGeometry for the growing points and disposing the old geometry
   * allows the line to continuously expand across the entire drag gesture.
   */
  updateGeometry() {
    if (this.localPoints.length < 2) return;
    const flatPoints = this.localPoints.flatMap(p => [p.x, p.y, p.z]);
    const oldGeom = this.geometry;
    this.geometry = new LineGeometry();
    this.geometry.setPositions(flatPoints);
    this.mesh.geometry = this.geometry;
    this.mesh.computeLineDistances();
    if (oldGeom) oldGeom.dispose();
  }

  /** Sync LineMaterial resolution on window resize */
  updateResolution(w, h) {
    this.material.resolution.set(w, h);
  }

  /** Release GPU resources when this stroke is permanently discarded */
  dispose() {
    this.geometry.dispose();
    this.material.dispose();
    this.localPoints = [];
    this.bufferPoints = [];
    this.screenPoints = [];
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// GreasePencilManager — main drawing controller
// ─────────────────────────────────────────────────────────────────────────────
export class GreasePencilManager {
  /**
   * @param {THREE.Scene}   scene              - main Three.js scene
   * @param {THREE.Camera}  camera             - perspective camera
   * @param {OrbitControls} orbitControls      - disabled during draw drag
   * @param {THREE.Vector2} resolution         - canvas pixel resolution
   * @param {Function}      onStrokeCountChange - React setState for toolbar UI
   * @param {HTMLElement}   domElement         - canvas DOM element for screen-to-NDC projection
   */
  constructor(scene, camera, orbitControls, resolution, onStrokeCountChange, domElement) {
    this.scene               = scene;
    this.camera              = camera;
    this.controls            = orbitControls;
    this.resolution          = resolution;
    this.onStrokeCountChange = onStrokeCountChange;
    this.domElement          = domElement || null;

    this.raycaster = new THREE.Raycaster();

    // Active in-progress stroke state
    this.activeSession   = null;
    this.targetOrgan     = null;
    this.activeMark      = null;   // { colorHex, widthPx, label }
    this._lastWorldPoint = null;
    this.lastScreenX     = 0;
    this.lastScreenY     = 0;
    this.startScreenX    = 0;
    this.startScreenY    = 0;
    this.isLoopSnappable = false;

    // Loop closure callback: ({ organName, contourPoints, anchorPoint, markLabel, markType, parentOrgan })
    this.onLoopClosed = null;

    // Pre-loaded patient ROIs: [{ ticket, lineMesh, badgeGroup, proxySphere, parentOrgan }]
    this.patientROIs = [];

    // Undo / redo history
    this.historyStack = []; // [{ session, parentOrgan, markLabel, isClosed, surfaceAnchor }]
    this.redoStack    = []; // same shape

    // Minimum distance between vertices in scene space (approx 0.3mm)
    this.MIN_DIST_SQ = 0.0000001;
    this.organMeshes = [];
  }

  /** Convert canvas pixel coordinates to Three.js NDC [-1, 1] */
  screenToNDC(canvasX, canvasY) {
    const rect = this.domElement
      ? this.domElement.getBoundingClientRect()
      : { width: this.resolution.x, height: this.resolution.y };
    return new THREE.Vector2(
      (canvasX / rect.width) * 2 - 1,
      -(canvasY / rect.height) * 2 + 1
    );
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  /**
   * Begin a stroke on pointerdown.
   * @param {number}        screenX     - pointer clientX
   * @param {number}        screenY     - pointer clientY
   * @param {THREE.Mesh[]}  organMeshes - raycasting targets
   * @param {Object}        markConfig  - { colorHex, widthPx, label }
   */
  onStart(screenX, screenY, organMeshes, markConfig) {
    this.organMeshes     = organMeshes || [];
    this.lastScreenX     = screenX;
    this.lastScreenY     = screenY;
    this.startScreenX    = screenX;
    this.startScreenY    = screenY;
    this.isLoopSnappable = false;

    const mouseNDC = this.screenToNDC(screenX, screenY);
    this.raycaster.setFromCamera(mouseNDC, this.camera);
    const intersects = this.raycaster.intersectObjects(this.organMeshes, false);
    if (intersects.length === 0) return;

    // Lock orbit during stroke
    this.controls.enabled = false;

    const hit            = intersects[0];
    this.targetOrgan     = hit.object;
    this.activeMark      = markConfig;
    this._lastWorldPoint = null;

    this.activeSession = new StrokeSession(
      markConfig.colorHex,
      markConfig.widthPx,
      this.resolution
    );

    // Parent stroke mesh to organ — strokes move/rotate with the organ
    this.targetOrgan.add(this.activeSession.mesh);

    // New drawing invalidates redo history
    this.redoStack.forEach(a => a.session.dispose());
    this.redoStack = [];

    this._addPoint(hit, true, screenX, screenY);
  }

  /**
   * Extend the stroke on pointermove via Screen-Space Shrinkwrap Raycasting.
   * Also monitors proximity to starting point to detect loop closure.
   *
   * @param {number} screenX - current pointer clientX
   * @param {number} screenY - current pointer clientY
   */
  onMove(screenX, screenY) {
    if (!this.activeSession || !this.targetOrgan) return;

    // 1. Calculate screen-space pixel delta
    const dx = screenX - this.lastScreenX;
    const dy = screenY - this.lastScreenY;
    const distance = Math.hypot(dx, dy);

    // 2. Sample densely every 4 screen pixels, capped at 25 raycasts per event
    const STEP_PIXELS = 4;
    const steps = Math.min(Math.max(Math.floor(distance / STEP_PIXELS), 1), 25);

    let addedAny = false;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const interpX = this.lastScreenX + dx * t;
      const interpY = this.lastScreenY + dy * t;

      const ndc = this.screenToNDC(interpX, interpY);
      this.raycaster.setFromCamera(ndc, this.camera);

      // Raycast against the locked target organ first, with fallback to organ meshes
      let intersects = this.raycaster.intersectObject(this.targetOrgan, false);
      if (intersects.length === 0 && this.organMeshes && this.organMeshes.length > 0) {
        intersects = this.raycaster.intersectObjects(this.organMeshes, false);
      }

      if (intersects.length > 0) {
        if (this._addPoint(intersects[0], false, interpX, interpY)) {
          addedAny = true;
        }
      }
    }

    if (addedAny) {
      this.activeSession.updateGeometry();
    }

    // 3. Loop Closure Detection: check if cursor returned close to the stroke origin
    if (this.activeSession.localPoints.length >= 8) {
      const distToStart = Math.hypot(screenX - this.startScreenX, screenY - this.startScreenY);
      this.isLoopSnappable = distToStart < 45; // Within 45px of starting point
    } else {
      this.isLoopSnappable = false;
    }

    this.lastScreenX = screenX;
    this.lastScreenY = screenY;
  }

  /**
   * Finalise the stroke on mouseup.
   * If a loop closure was detected (by screen proximity or 3D boundary ratio),
   * automatically snaps closed, highlights the enclosed surface faces, and notifies React.
   */
  onEnd() {
    if (this.activeSession) {
      if (this.activeSession.localPoints.length >= 2) {
        let isClosed = false;
        let surfaceAnchor = null;
        let loopData = null;

        const firstPoint = this.activeSession.localPoints[0];
        const lastPoint = this.activeSession.localPoints[this.activeSession.localPoints.length - 1];

        // 2D screen distance between stroke start and stroke end
        let distScreen = Infinity;
        let sp0 = null;
        if (this.activeSession.screenPoints.length >= 2) {
          sp0 = this.activeSession.screenPoints[0];
          const spN = this.activeSession.screenPoints[this.activeSession.screenPoints.length - 1];
          const x0 = sp0.x !== undefined ? sp0.x : sp0[0];
          const y0 = sp0.y !== undefined ? sp0.y : sp0[1];
          const xN = spN.x !== undefined ? spN.x : spN[0];
          const yN = spN.y !== undefined ? spN.y : spN[1];
          distScreen = Math.hypot(xN - x0, yN - y0);
        }

        // 3D local boundary ratio check
        const strokeBox = new THREE.Box3().setFromPoints(this.activeSession.localPoints);
        const strokeSize = strokeBox.getSize(new THREE.Vector3());
        const maxStrokeDim = Math.max(strokeSize.x, strokeSize.y, strokeSize.z);
        const dist3D = firstPoint.distanceTo(lastPoint);

        // A closed loop is detected if:
        // - At least 8 sampled points
        // - And either: snap flag is true, screen distance < 55px, or 3D gap < 35% of stroke size
        const isLoopDetected = this.activeSession.localPoints.length >= 8 && (
          this.isLoopSnappable ||
          distScreen < 55 ||
          (maxStrokeDim > 0 && dist3D < maxStrokeDim * 0.35)
        );

        if (isLoopDetected) {
          this.activeSession.localPoints.push(firstPoint.clone());
          if (sp0) {
            this.activeSession.screenPoints.push({
              x: sp0.x !== undefined ? sp0.x : sp0[0],
              y: sp0.y !== undefined ? sp0.y : sp0[1]
            });
          }
          this.activeSession.updateGeometry();
          isClosed = true;

          // Extract exact mesh faces enclosed by the loop
          let faceIndices = [];
          let patchResult = null;
          try {
            faceIndices = extractEnclosedFaces(
              this.targetOrgan,
              this.activeSession.localPoints,
              this.activeSession.screenPoints,
              this.camera,
              this.domElement
            );

            patchResult = createSurfacePatchMesh(
              this.targetOrgan,
              faceIndices,
              this.activeMark?.colorHex ?? 0xf97316,
              {
                organName: this.targetOrgan.name,
                markLabel: this.activeMark?.label ?? 'Consultation ROI',
              }
            );

            if (patchResult) {
              this.targetOrgan.add(patchResult.patchGroup);
            }
          } catch (err) {
            console.error('Failed to extract enclosed faces or create patch:', err);
          }

          surfaceAnchor = this.calculateSurfaceAnchor(this.targetOrgan, this.activeSession.localPoints);
          loopData = {
            organName:     this.targetOrgan.name,
            contourPoints: this.activeSession.localPoints.flatMap(p => [p.x, p.y, p.z]),
            faceIndices:   faceIndices,
            patchGroup:    patchResult ? patchResult.patchGroup : null,
            patchMesh:     patchResult ? patchResult.patchMesh : null,
            anchorPoint:   surfaceAnchor,
            markLabel:     this.activeMark?.label ?? 'Consultation ROI',
            parentOrgan:   this.targetOrgan,
          };
        }

        // Valid stroke — commit to history
        this.historyStack.push({
          session:       this.activeSession,
          parentOrgan:   this.targetOrgan,
          markLabel:     this.activeMark?.label ?? 'Annotation',
          isClosed,
          surfaceAnchor,
          loopData,
          patchGroup:    loopData?.patchGroup || null,
        });
        this._notifyCount();

        // If loop is closed, fire callback to notify React
        if (loopData && typeof this.onLoopClosed === 'function') {
          this.onLoopClosed(loopData);
        }
      } else {
        // Too short to render — discard cleanly
        if (this.targetOrgan) this.targetOrgan.remove(this.activeSession.mesh);
        this.activeSession.dispose();
      }
    }

    this.activeSession   = null;
    this.targetOrgan     = null;
    this._lastWorldPoint = null;
    this.isLoopSnappable = false;
    this.controls.enabled = true;
  }

  /**
   * Calculates a surface anchor point on the organ geometry.
   * Solves the Concave Centroid Trap by finding the nearest real surface vertex
   * to the contour's bounding center, ensuring badges never float in empty 3D space.
   *
   * @param {THREE.Mesh} organ
   * @param {THREE.Vector3[]} localPoints
   * @returns {THREE.Vector3}
   */
  calculateSurfaceAnchor(organ, localPoints) {
    if (!localPoints || localPoints.length === 0) return new THREE.Vector3();

    // 1. Calculate bounding box center of contour in local space
    const box = new THREE.Box3();
    localPoints.forEach(p => box.expandByPoint(p));
    const center = new THREE.Vector3();
    box.getCenter(center);

    // 2. Find nearest actual vertex on organ geometry (still in local space)
    let localAnchor = center.clone();
    if (organ && organ.geometry && organ.geometry.attributes.position) {
      const pos = organ.geometry.attributes.position;
      let nearestDistSq = Infinity;
      const nearestVertex = new THREE.Vector3();
      const currentVertex = new THREE.Vector3();

      for (let i = 0; i < pos.count; i += 4) {
        currentVertex.fromBufferAttribute(pos, i);
        const dSq = currentVertex.distanceToSquared(center);
        if (dSq < nearestDistSq) {
          nearestDistSq = dSq;
          nearestVertex.copy(currentVertex);
        }
      }

      if (nearestDistSq < Infinity) {
        localAnchor = nearestVertex;
      }
    }

    // 3. Convert from organ local space → world space so focusCamera can use it directly
    if (organ) {
      organ.updateMatrixWorld(false);
      localAnchor.applyMatrix4(organ.matrixWorld);
    }

    return localAnchor;
  }

  /**
   * Updates all patient-side closed-loop ROI contours and Blender-style surface patches on the organ meshes.
   * Renders clean, conforming surface face highlights with facet wireframes and outer ribbon borders.
   */
  updatePatientROIs(tickets, activeTicket, organMeshes) {
    // 1. Dispose existing patient ROIs
    if (this.patientROIs && this.patientROIs.length > 0) {
      this.patientROIs.forEach(roi => {
        if (roi.parentOrgan) {
          if (roi.patchGroup) roi.parentOrgan.remove(roi.patchGroup);
          if (roi.lineMesh) roi.parentOrgan.remove(roi.lineMesh);
        }
        if (roi.patchMesh) {
          roi.patchMesh.geometry.dispose();
          roi.patchMesh.material.dispose();
        }
        if (roi.lineMesh) {
          roi.lineMesh.geometry.dispose();
          roi.lineMesh.material.dispose();
        }
      });
    }
    this.patientROIs = [];

    if (!tickets || !organMeshes || organMeshes.length === 0) return;

    tickets.forEach(ticket => {
      const organ = organMeshes.find(m => 
        m.name === ticket.componentId || 
        m.name.toLowerCase() === ticket.componentId?.toLowerCase()
      );
      if (!organ) return;

      const isSelected = activeTicket && activeTicket.interaction_id === ticket.interaction_id;
      const isPending = ticket.status === 'pending';
      // Clinical colors: Pending = clinical coral/rose (0xef4444), Answered = clinical emerald (0x10b981)
      const colorHex = isPending ? 0xef4444 : 0x10b981;

      // 1. Create Blender-Style Zero-Alloc Surface Patch
      let patchResult = null;
      if (ticket.faceIndices && ticket.faceIndices.length > 0) {
        patchResult = createSurfacePatchMesh(organ, ticket.faceIndices, colorHex, {
          type: 'patient_roi',
          ticket,
          interaction_id: ticket.interaction_id
        });
        if (patchResult) {
          organ.add(patchResult.patchGroup);
          if (isSelected) {
            patchResult.patchMesh.material.opacity = 0.75;
          }
        }
      }

      // 2. Create Outer Perimeter Contour Line2 (if contour points available)
      let lineMesh = null;
      if (ticket.contourPoints && ticket.contourPoints.length >= 6) {
        const lineGeom = new LineGeometry();
        lineGeom.setPositions(ticket.contourPoints);

        const lineMat = new LineMaterial({
          color: new THREE.Color(colorHex),
          linewidth: isSelected ? 7 : 4,
          resolution: this.resolution.clone(),
          depthTest: true,
          depthWrite: false,
          transparent: true,
          opacity: 0.95,
          alphaToCoverage: true,
          polygonOffset: true,
          polygonOffsetFactor: -6,
          polygonOffsetUnits: -6,
        });

        lineMesh = new Line2(lineGeom, lineMat);
        lineMesh.renderOrder = 998;
        lineMesh.frustumCulled = false;
        organ.add(lineMesh);
      }

      this.patientROIs.push({
        ticket,
        patchGroup: patchResult ? patchResult.patchGroup : null,
        patchMesh:  patchResult ? patchResult.patchMesh : null,
        lineMesh,
        parentOrgan: organ,
      });
    });
  }

  /**
   * Raycast against closed-loop ROIs.
   * Priority 1 target: Tests the exact Blender-style surface patch triangles.
   * Clicking any face of the highlighted patch guarantees an instant, 100% accurate hit.
   */
  getRaycastTicket(raycaster) {
    if (!this.patientROIs || this.patientROIs.length === 0) return null;

    const patchMeshes = this.patientROIs
      .map(roi => roi.patchMesh)
      .filter(Boolean);

    if (patchMeshes.length > 0) {
      const hits = raycaster.intersectObjects(patchMeshes, false);
      if (hits.length > 0) {
        return hits[0].object.userData.ticket || null;
      }
    }

    return null;
  }

  /**
   * Cancel an in-progress stroke (e.g. Escape key press).
   */
  onCancel() {
    if (this.activeSession && this.targetOrgan) {
      this.targetOrgan.remove(this.activeSession.mesh);
      this.activeSession.dispose();
    }
    this.activeSession   = null;
    this.targetOrgan     = null;
    this._lastWorldPoint = null;
    this.controls.enabled = true;
  }

  /** Remove the last committed stroke. */
  undo() {
    const last = this.historyStack.pop();
    if (last) {
      last.parentOrgan.remove(last.session.mesh);
      if (last.patchGroup && last.parentOrgan) {
        last.parentOrgan.remove(last.patchGroup);
      }
      this.redoStack.push(last);
      this._notifyCount();
      this._syncActiveLoop();
    }
  }

  /** Re-apply the last undone stroke. */
  redo() {
    const next = this.redoStack.pop();
    if (next) {
      next.parentOrgan.add(next.session.mesh);
      if (next.patchGroup && next.parentOrgan) {
        next.parentOrgan.add(next.patchGroup);
      }
      this.historyStack.push(next);
      this._notifyCount();
      this._syncActiveLoop();
    }
  }

  /**
   * Clear all strokes, or only strokes on a specific organ.
   * @param {THREE.Mesh|null} organFilter
   */
  clearAll(organFilter = null) {
    const toRemove = organFilter
      ? this.historyStack.filter(a => a.parentOrgan === organFilter)
      : [...this.historyStack];

    toRemove.forEach(a => {
      a.parentOrgan.remove(a.session.mesh);
      if (a.patchGroup && a.parentOrgan) {
        a.parentOrgan.remove(a.patchGroup);
      }
      a.session.dispose();
    });

    this.historyStack = organFilter
      ? this.historyStack.filter(a => a.parentOrgan !== organFilter)
      : [];

    this.redoStack.forEach(a => {
      if (a.patchGroup && a.parentOrgan) {
        a.parentOrgan.remove(a.patchGroup);
      }
      a.session.dispose();
    });
    this.redoStack = [];

    this._notifyCount();
    this._syncActiveLoop();
  }

  /** Sync the active closed loop ROI with React after undo/redo/clear */
  _syncActiveLoop() {
    if (typeof this.onLoopClosed === 'function') {
      const latestClosed = [...this.historyStack].reverse().find(entry => entry.isClosed && entry.loopData);
      this.onLoopClosed(latestClosed ? latestClosed.loopData : null);
    }
  }

  /** Sync all LineMaterial resolutions on window resize. */
  updateResolution(w, h) {
    this.resolution.set(w, h);
    this.historyStack.forEach(a => a.session.updateResolution(w, h));
    if (this.activeSession) this.activeSession.updateResolution(w, h);
    if (this.patientROIs) {
      this.patientROIs.forEach(r => {
        if (r.lineMesh && r.lineMesh.material) {
          r.lineMesh.material.resolution.set(w, h);
        }
      });
    }
  }

  get strokeCount() {
    return this.historyStack.length;
  }

  // ── Serialization ──────────────────────────────────────────────────────────

  /**
   * Serialize all strokes for Firestore storage.
   * Points stored as flat float array [x,y,z, x,y,z, ...] in organ local space.
   * Flat arrays are significantly smaller than nested Vector3 object arrays.
   * @returns {Object[]}
   */
  serialize() {
    return this.historyStack.map(action => ({
      organName: action.parentOrgan.name,
      markType:  action.markLabel,
      colorHex:  action.session.colorHex,
      widthPx:   action.session.widthPx,
      points:    action.session.localPoints.flatMap(p => [p.x, p.y, p.z]),
    }));
  }

  /**
   * Restore strokes from a serialized payload (e.g. loaded from Firestore).
   * @param {Object[]}      data        - array from serialize()
   * @param {THREE.Mesh[]}  organMeshes - the scene's segment meshes
   */
  deserialize(data, organMeshes) {
    if (!Array.isArray(data)) return;

    data.forEach(entry => {
      const organ = organMeshes.find(m => m.name === entry.organName);
      if (!organ || !Array.isArray(entry.points) || entry.points.length < 6) return;

      const session = new StrokeSession(
        entry.colorHex,
        entry.widthPx,
        this.resolution.clone()
      );

      // Reconstruct Vector3 localPoints from flat float array
      const pts = entry.points;
      for (let i = 0; i + 2 < pts.length; i += 3) {
        session.localPoints.push(new THREE.Vector3(pts[i], pts[i + 1], pts[i + 2]));
      }

      if (session.localPoints.length >= 2) {
        session.updateGeometry();
        organ.add(session.mesh);

        this.historyStack.push({
          session,
          parentOrgan: organ,
          markLabel:   entry.markType,
        });
      } else {
        session.dispose();
      }
    });

    this._notifyCount();
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  /**
   * Core per-point logic called from onStart and onMove:
   *  1. Compute world-space surface point with face-normal offset
   *  2. Minimum distance gate (prevents duplicate point stacking)
   *  3. Convert to organ local space (glues stroke to anatomical mesh)
   *  4. Rebuild smooth Catmull-Rom spline curve geometry
   *
   * @param {THREE.Intersection} hit
   */
  _addPoint(hit, shouldUpdate = true, screenX = null, screenY = null) {
    if (!hit.face) return false; // Degenerate face — skip

    // 1. Normal offset: lifts stroke slightly off surface so curve doesn't clip convex geometry
    const worldNormal = hit.face.normal.clone()
      .applyQuaternion(hit.object.getWorldQuaternion(new THREE.Quaternion()))
      .normalize();
    const surfacePoint = hit.point.clone().addScaledVector(worldNormal, 0.0016);

    // 2. Minimum distance gate — prevents vertex pile-up when mouse is stationary
    if (this._lastWorldPoint) {
      if (surfacePoint.distanceToSquared(this._lastWorldPoint) < this.MIN_DIST_SQ) return false;
    }
    this._lastWorldPoint = surfacePoint.clone();

    // 3. Convert directly to organ local coordinates
    const localPoint = this.targetOrgan.worldToLocal(surfacePoint.clone());

    // 4. Strict Float Precision Guard in Local Space:
    // Ensures adjacent spline control points are structurally distinct in 3D space,
    // completely preventing chordal/centripetal division-by-zero math anomalies (exploding curves).
    if (this.activeSession.localPoints.length > 0) {
      const lastPoint = this.activeSession.localPoints[this.activeSession.localPoints.length - 1];
      const distSq = localPoint.distanceToSquared(lastPoint);
      if (distSq < 0.0000001) return false;
    }

    this.activeSession.localPoints.push(localPoint);

    // Record canvas-space coordinates for Point-in-Polygon testing
    if (screenX !== null && screenY !== null) {
      this.activeSession.screenPoints.push({ x: screenX, y: screenY });
    } else {
      const p = surfacePoint.clone().project(this.camera);
      const rect = this.domElement ? this.domElement.getBoundingClientRect() : { width: this.resolution.x, height: this.resolution.y };
      const sx = (p.x * 0.5 + 0.5) * rect.width;
      const sy = (-(p.y * 0.5) + 0.5) * rect.height;
      this.activeSession.screenPoints.push({ x: sx, y: sy });
    }

    // 5. Update the live mesh
    if (shouldUpdate) {
      this.activeSession.updateGeometry();
    }
    return true;
  }

  /** Push new stroke count and redo count to React state for toolbar UI. */
  _notifyCount() {
    if (typeof this.onStrokeCountChange === 'function') {
      this.onStrokeCountChange(this.historyStack.length, this.redoStack.length);
    }
  }
}

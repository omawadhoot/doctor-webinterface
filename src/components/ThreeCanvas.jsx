import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Edit3, Eye, RotateCcw, Trash2, Layers, Focus, Undo2, Redo2 } from 'lucide-react';
import { GreasePencilManager } from './GreasePencil.js';

export default function ThreeCanvas({ 
  tickets, 
  activeTicket, 
  onSelectTicket, 
  activeComponentId, 
  onSelectComponent, 
  onResetView,
  onDoctorLoopClosed,
  hasPendingAnnotation = false,
  allowConsecutiveAnnotation = false,
  onRequestConsecutiveAnnotation,
  onRegisterClearAll,
  onRegisterResetDrawMode,
  onPatientLoopClosed,
  onRegisterPatientAnnotate
}) {
  const mountRef = useRef(null);
  
  // Annotation Drawing & Focus Isolation States
  const [isDrawMode, setIsDrawMode] = useState(false);
  const [isPatientAnnotateMode, setIsPatientAnnotateMode] = useState(false);
  const [isFocusIso, setIsFocusIso] = useState(true);
  const [selectedMarkType, setSelectedMarkType] = useState('Pain');
  const [activeStrokeCount, setActiveStrokeCount] = useState(0);
  const [redoCount, setRedoCount] = useState(0);

  const isDrawModeRef            = useRef(isDrawMode);
  const isPatientAnnotateModeRef = useRef(isPatientAnnotateMode);
  const isFocusIsoRef            = useRef(isFocusIso);
  const selectedMarkTypeRef      = useRef(selectedMarkType);
  const controlsRef              = useRef(null);

  useEffect(() => { 
    isDrawModeRef.current = isDrawMode;
    if (controlsRef.current) {
      controlsRef.current.enabled = !isDrawMode;
    }
  }, [isDrawMode]);
  useEffect(() => { isPatientAnnotateModeRef.current = isPatientAnnotateMode; }, [isPatientAnnotateMode]);
  useEffect(() => { isFocusIsoRef.current = isFocusIso; }, [isFocusIso]);
  useEffect(() => { selectedMarkTypeRef.current = selectedMarkType; }, [selectedMarkType]);

  // Mark Types — semantic colours matching Meta Quest 3 Bento 2 preset
  const MARK_TYPES = {
    Pain:   { label: 'Pain / Discomfort', colorHex: 0xf97316, widthPx: 6, cssColor: 'bg-orange-500', text: 'text-orange-400' },
    Margin: { label: 'Surgical Margin',   colorHex: 0x3b82f6, widthPx: 6, cssColor: 'bg-blue-500',   text: 'text-blue-400'   },
    Note:   { label: 'Area of Interest',  colorHex: 0xa855f7, widthPx: 6, cssColor: 'bg-purple-500', text: 'text-purple-400' },
    Query:  { label: 'Question / Inquiry',colorHex: 0xeab308, widthPx: 6, cssColor: 'bg-yellow-500', text: 'text-yellow-400' },
  };

  const focusCameraRef        = useRef(null);
  const clearAnnotationsRef   = useRef(null);
  const undoStrokeRef         = useRef(null);
  const redoStrokeRef         = useRef(null);
  const updatePatientROIsRef  = useRef(null);

  const ticketsRef                  = useRef(tickets);
  const activeTicketRef             = useRef(activeTicket);
  const activeComponentIdRef        = useRef(activeComponentId);
  const onSelectTicketRef           = useRef(onSelectTicket);
  const onSelectComponentRef        = useRef(onSelectComponent);
  const onDoctorLoopClosedRef       = useRef(onDoctorLoopClosed);
  const onPatientLoopClosedRef      = useRef(onPatientLoopClosed);
  const onResetViewRef              = useRef(onResetView);

  const hasPendingAnnotationRef = useRef(hasPendingAnnotation);
  const allowConsecutiveAnnotationRef = useRef(allowConsecutiveAnnotation);
  const onRequestConsecutiveAnnotationRef = useRef(onRequestConsecutiveAnnotation);

  useEffect(() => { hasPendingAnnotationRef.current = hasPendingAnnotation; }, [hasPendingAnnotation]);
  useEffect(() => { allowConsecutiveAnnotationRef.current = allowConsecutiveAnnotation; }, [allowConsecutiveAnnotation]);
  useEffect(() => { onRequestConsecutiveAnnotationRef.current = onRequestConsecutiveAnnotation; }, [onRequestConsecutiveAnnotation]);

  useEffect(() => { ticketsRef.current = tickets; }, [tickets]);
  useEffect(() => { activeTicketRef.current = activeTicket; }, [activeTicket]);
  useEffect(() => { activeComponentIdRef.current = activeComponentId; }, [activeComponentId]);
  useEffect(() => { onSelectTicketRef.current = onSelectTicket; }, [onSelectTicket]);
  useEffect(() => { onSelectComponentRef.current = onSelectComponent; }, [onSelectComponent]);
  useEffect(() => { onDoctorLoopClosedRef.current = onDoctorLoopClosed; }, [onDoctorLoopClosed]);
  useEffect(() => { onPatientLoopClosedRef.current = onPatientLoopClosed; }, [onPatientLoopClosed]);
  useEffect(() => { onResetViewRef.current = onResetView; }, [onResetView]);

  useEffect(() => {
    const currentMount = mountRef.current;
    if (!currentMount) return;

    // ----------------------------------------
    // SCENE & CAMERA SETUP (CLINICAL DIAGNOSTIC ENVIRONMENT)
    // ----------------------------------------
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#11141c');
    scene.fog = new THREE.FogExp2('#11141c', 0.06);

    const camera = new THREE.PerspectiveCamera(
      45, 
      currentMount.clientWidth / currentMount.clientHeight, 
      0.05, 
      100
    );
    camera.position.set(0, 0.4, 0.9);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(currentMount.clientWidth, currentMount.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    currentMount.appendChild(renderer.domElement);

    // ----------------------------------------
    // LIGHTS (CLINICAL SURGICAL ILLUMINATION)
    // ----------------------------------------
    const ambientLight = new THREE.AmbientLight('#2a3245', 1.8);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight('#ffffff', 2.6);
    dirLight.position.set(2, 4, 3);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    dirLight.shadow.bias = -0.0005;
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight('#8fa1bc', 1.2);
    fillLight.position.set(-2, 1, -2);
    scene.add(fillLight);

    const focusLight = new THREE.PointLight('#f1f5f9', 1.2, 8);
    focusLight.position.set(0, 0, 1.2);
    scene.add(focusLight);

    // Subtle Surgical Floor Grid
    const gridHelper = new THREE.GridHelper(10, 20, '#262f42', '#181d28');
    gridHelper.position.y = -0.4;
    scene.add(gridHelper);

    // ----------------------------------------
    // REAL 3D ABDOMINAL MODEL LOADER
    // ----------------------------------------
    const modelGroup = new THREE.Group();
    scene.add(modelGroup);
    
    const segmentMeshes = [];
    const envelopeMeshes = [];

    const gltfLoader = new GLTFLoader();
    gltfLoader.load(
      "/AbdominalRoot.glb",
      (gltf) => {
        const importedScene = gltf.scene;

        const box = new THREE.Box3().setFromObject(importedScene);
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        box.getCenter(center);
        box.getSize(size);

        importedScene.position.sub(center);

        const maxDim = Math.max(size.x, size.y, size.z);
        if (maxDim > 0) {
          const scaleFactor = 0.45 / maxDim;
          importedScene.scale.set(scaleFactor, scaleFactor, scaleFactor);
        }

        // Update world matrices after positioning and scaling
        importedScene.updateMatrixWorld(true);

        // Un-nest any meshes that are children of other meshes (specifically hepatictumor under liver)
        // so that parent visibility toggling in Focus Solo mode does not hide nested organs!
        const nestedMeshes = [];
        importedScene.traverse((child) => {
          if (child.isMesh && child.parent && child.parent.isMesh) {
            nestedMeshes.push(child);
          }
        });

        nestedMeshes.forEach((nested) => {
          if (nested.parent && nested.parent.parent) {
            nested.parent.parent.attach(nested);
          } else {
            importedScene.attach(nested);
          }
        });

        importedScene.traverse((child) => {
          if (child.isMesh) {
            // Flag known inverted DICOM assets at load time for deterministic normal winding handling
            child.userData.isInvertedDICOM = true;

            const mat = child.material;
            if (mat) {
              child.userData.originalEmissive = mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000);
              child.userData.originalEmissiveIntensity = mat.emissiveIntensity ?? 0;
            }

            const lowerName = child.name.toLowerCase();
            if (
              child.name === 'Root_Center' || 
              lowerName === 'body_envelope' ||
              lowerName === 'body' ||
              lowerName === 'envelope' ||
              lowerName.startsWith('root')
            ) {
              child.material = child.material.clone();
              child.material.transparent = true;
              child.material.opacity = 0.12;
              child.material.depthWrite = false;
              child.material.metalness = 0.1;
              child.material.roughness = 0.8;
              child.raycast = () => {}; // Disable raycasting so pointer clicks pass through to inner organs
              
              const wireframeGeom = new THREE.EdgesGeometry(child.geometry);
              const wireMaterial = new THREE.LineBasicMaterial({ 
                color: 0x475569, 
                transparent: true, 
                opacity: 0.15 
              });
              const wireframe = new THREE.LineSegments(wireframeGeom, wireMaterial);
              wireframe.raycast = () => {};
              child.add(wireframe);
              child.userData.wireframe = wireframe;
              envelopeMeshes.push(child);
              return;
            }

            segmentMeshes.push(child);

            const wireframeGeom = new THREE.EdgesGeometry(child.geometry, 15);
            const wireMaterial = new THREE.LineBasicMaterial({ 
              color: 0x000000, 
              transparent: true,
              opacity: 0.85
            });
            const wireframe = new THREE.LineSegments(wireframeGeom, wireMaterial);
            wireframe.raycast = () => {};
            wireframe.visible = false;
            child.add(wireframe);
            child.userData.wireframe = wireframe;
          }
        });

        modelGroup.add(importedScene);
        importedScene.updateMatrixWorld(true);
        if (updatePatientROIsRef.current) {
          updatePatientROIsRef.current(ticketsRef.current, activeTicketRef.current);
        }
        focusCamera(activeTicket, activeComponentId);
      }
    );

    // ----------------------------------------
    // ORBIT CONTROLS
    // ----------------------------------------
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.minDistance = 0.05;
    controls.maxDistance = 10;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;
    controls.enabled = !isDrawModeRef.current;

    // ----------------------------------------
    // GREASE PENCIL 3D STROKE ENGINE
    // ----------------------------------------
    // Use renderer.getSize() — guaranteed correct after renderer.setSize() above.
    // clientWidth/clientHeight can be 0 at effect mount time (before layout).
    const canvasResolution = renderer.getSize(new THREE.Vector2());

    const domElement = renderer.domElement;
    domElement.style.touchAction = 'none';
    domElement.style.userSelect = 'none';

    const greasePencil = new GreasePencilManager(
      scene,
      camera,
      controls,
      canvasResolution,
      (count, redos = 0) => {
        setActiveStrokeCount(count);
        setRedoCount(redos);
      },
      domElement
    );

    // Wire closed loop detection callback — forks between patient and doctor modes
    greasePencil.onLoopClosed = (loopData) => {
      if (isPatientAnnotateModeRef.current) {
        // Patient annotation: fire patient callback then exit annotate mode
        if (onPatientLoopClosedRef.current) {
          onPatientLoopClosedRef.current(loopData);
        }
        setIsPatientAnnotateMode(false);
        setIsDrawMode(false);
      } else {
        // Doctor annotation: fire doctor callback (opens right sidebar form)
        if (onDoctorLoopClosedRef.current) {
          onDoctorLoopClosedRef.current(loopData);
        }
      }
    };

    // Expose patient annotate trigger so SimulationPanel can request draw mode for a given segment
    if (typeof onRegisterPatientAnnotate === 'function') {
      onRegisterPatientAnnotate((targetSegmentName) => {
        // Pre-select the organ by component name so GreasePencil targets the right mesh on first click
        greasePencil.organMeshes = segmentMeshes;
        const targetMesh = segmentMeshes.find(
          m => m.name === targetSegmentName || m.name.toLowerCase() === targetSegmentName?.toLowerCase()
        ) || null;
        greasePencil.targetOrgan = targetMesh;
        setIsPatientAnnotateMode(true);
        setIsDrawMode(true);
      });
    }

    // Wire patient ROI synchronization
    updatePatientROIsRef.current = (tList, aTicket) => {
      if (segmentMeshes.length > 0) {
        greasePencil.updatePatientROIs(tList || [], aTicket || null, segmentMeshes);
      }
    };

    // Wire refs so React toolbar buttons can call engine methods
    clearAnnotationsRef.current = () => greasePencil.clearAll();
    undoStrokeRef.current       = () => greasePencil.undo();
    redoStrokeRef.current       = () => greasePencil.redo();

    // Expose clearAll to parent (App.jsx) so deleting a response also clears the 3D scene
    if (typeof onRegisterClearAll === 'function') {
      onRegisterClearAll(() => greasePencil.clearAll());
    }

    // Expose resetDrawMode to parent so submitting a response exits annotate mode (without clearing scene)
    if (typeof onRegisterResetDrawMode === 'function') {
      onRegisterResetDrawMode(() => {
        setIsDrawMode(false);
      });
    }

    // ----------------------------------------
    // INTERACTION & RAYCASTING (POINTER EVENTS)
    // ----------------------------------------
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let isPointerDown = false;
    let startX = 0;
    let startY = 0;

    const getNDC = (event) => {
      const rect = domElement.getBoundingClientRect();
      return new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width)  *  2 - 1,
        ((event.clientY - rect.top)  / rect.height) * -2 + 1
      );
    };

    const handlePointerDown = (event) => {
      if (event.button !== 0) return; // Only primary button

      isPointerDown  = true;
      startX = event.clientX;
      startY = event.clientY;
      isMovingCamera = false;

      const rect = domElement.getBoundingClientRect();
      const canvasX = event.clientX - rect.left;
      const canvasY = event.clientY - rect.top;

      const ndc = getNDC(event);
      mouse.copy(ndc);

      if (isDrawModeRef.current) {
        // Gate consecutive annotations if previous annotation is still awaiting address (doctor mode only)
        if (!isPatientAnnotateModeRef.current && hasPendingAnnotationRef.current && !allowConsecutiveAnnotationRef.current) {
          if (onRequestConsecutiveAnnotationRef.current) {
            onRequestConsecutiveAnnotationRef.current();
          }
          isPointerDown = false;
          return;
        }

        event.preventDefault();
        event.stopPropagation();
        try {
          domElement.setPointerCapture(event.pointerId);
        } catch (err) {}

        const currentMark = MARK_TYPES[selectedMarkTypeRef.current] || MARK_TYPES.Pain;
        greasePencil.onStart(canvasX, canvasY, segmentMeshes, currentMark);
      }
    };

    const handlePointerMove = (event) => {
      const ndc = getNDC(event);
      mouse.copy(ndc);

      if (isDrawModeRef.current && isPointerDown) {
        event.preventDefault();
        event.stopPropagation();
        const rect = domElement.getBoundingClientRect();
        const canvasX = event.clientX - rect.left;
        const canvasY = event.clientY - rect.top;
        greasePencil.onMove(canvasX, canvasY);
      }
    };

    const handlePointerUp = (event) => {
      if (!isPointerDown) return;
      isPointerDown = false;

      if (isDrawModeRef.current) {
        event.preventDefault();
        event.stopPropagation();
        try {
          domElement.releasePointerCapture(event.pointerId);
        } catch (err) {}
        greasePencil.onEnd();
        return;
      }

      // Normal Orbit Mode: Click-selection if not dragging camera
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      if (Math.sqrt(dx * dx + dy * dy) > 5) return;

      const ndc = getNDC(event);
      mouse.copy(ndc);
      raycaster.setFromCamera(ndc, camera);

      // Select the clicked anatomical organ without activating patient queries
      const intersects = raycaster.intersectObjects(segmentMeshes);
      if (intersects.length > 0) {
        if (onSelectComponentRef.current) onSelectComponentRef.current(intersects[0].object.name);
      }
    };

    const handlePointerCancel = (event) => {
      if (isPointerDown && isDrawModeRef.current) {
        try {
          domElement.releasePointerCapture(event.pointerId);
        } catch (err) {}
        greasePencil.onCancel();
      }
      isPointerDown = false;
    };

    // Keyboard Shortcuts: Escape (Cancel stroke), Ctrl+Z (Undo), Ctrl+Y / Ctrl+Shift+Z (Redo)
    const handleKeyDown = (event) => {
      // Don't intercept if user is typing inside text inputs or textareas
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (isDrawModeRef.current) {
          greasePencil.onCancel();
        }
        resetCameraView();
        if (onResetViewRef.current) {
          onResetViewRef.current();
        }
        return;
      }

      const isCtrlOrCmd = event.ctrlKey || event.metaKey;

      // Undo: Ctrl+Z (without Shift)
      if (isCtrlOrCmd && (event.key === 'z' || event.key === 'Z') && !event.shiftKey) {
        event.preventDefault();
        event.stopPropagation();
        greasePencil.undo();
        return;
      }

      // Redo: Ctrl+Y OR Ctrl+Shift+Z
      if (
        (isCtrlOrCmd && (event.key === 'y' || event.key === 'Y')) ||
        (isCtrlOrCmd && event.shiftKey && (event.key === 'z' || event.key === 'Z'))
      ) {
        event.preventDefault();
        event.stopPropagation();
        greasePencil.redo();
        return;
      }
    };

    const targetTarget = new THREE.Vector3(0, 0, 0);
    const targetCameraPos = new THREE.Vector3(0, 2, 5);
    let isMovingCamera = false;

    const zoomToMesh = (targetMesh) => {
      let desiredDistance = 0.45;

      if (targetMesh) {
        const box = new THREE.Box3().setFromObject(targetMesh);
        box.getCenter(targetTarget);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z);
        if (maxDim > 0) {
          // Adjust framing distance so small items like tumors zoom close up
          desiredDistance = THREE.MathUtils.clamp((maxDim / Math.tan((45 * Math.PI / 180) / 2)) * 1.5, 0.15, 0.65);
        }
      } else {
        targetTarget.set(0, 0, 0);
      }

      const currentDir = new THREE.Vector3().subVectors(camera.position, targetTarget);
      if (currentDir.lengthSq() < 0.0001) {
        currentDir.set(0, 0.2, 0.9);
      }
      currentDir.normalize();

      targetCameraPos.copy(targetTarget).addScaledVector(currentDir, desiredDistance);
      isMovingCamera = true;
    };

    const resetCameraView = () => {
      targetTarget.set(0, 0, 0);
      targetCameraPos.set(0, 0.4, 0.9);
      isMovingCamera = true;
    };

    const zoomToBox = (box, parentOrgan) => {
      box.getCenter(targetTarget);
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z);

      // Frame the annotation so it is clearly focused in view (close-up framing)
      const desiredDistance = THREE.MathUtils.clamp(
        (maxDim / Math.tan((45 * Math.PI / 180) / 2)) * 1.5,
        0.12,
        0.35
      );

      // Determine camera view direction:
      // Point outward from the parent organ's center towards the annotation
      let outwardDir = new THREE.Vector3();
      if (parentOrgan) {
        const organBox = new THREE.Box3().setFromObject(parentOrgan);
        const organCenter = new THREE.Vector3();
        organBox.getCenter(organCenter);
        outwardDir.subVectors(targetTarget, organCenter);
      }

      if (outwardDir.lengthSq() < 0.0001) {
        outwardDir.subVectors(camera.position, targetTarget);
      }
      if (outwardDir.lengthSq() < 0.0001) {
        outwardDir.set(0, 0.2, 0.9);
      }
      outwardDir.normalize();

      targetCameraPos.copy(targetTarget).addScaledVector(outwardDir, desiredDistance);
      isMovingCamera = true;
    };

    const focusCamera = (currentTicket, currentComp) => {
      if (currentTicket) {
        // Priority 1: Check if there is an active 3D annotation ROI for this ticket in greasePencil
        let targetBox = null;
        let targetOrgan = null;

        const roi = greasePencil.patientROIs?.find(
          r => r.ticket?.interaction_id === currentTicket.interaction_id
        );

        if (roi) {
          targetOrgan = roi.parentOrgan;
          const targetObj = roi.patchGroup || roi.lineMesh;
          if (targetObj) {
            targetOrgan?.updateMatrixWorld(true);
            targetObj.updateMatrixWorld(true);
            const b = new THREE.Box3().setFromObject(targetObj);
            if (!b.isEmpty()) {
              targetBox = b;
            }
          }
        }

        // Priority 1b: If not in patientROIs yet, compute from currentTicket.contourPoints
        if (!targetBox && currentTicket.contourPoints && currentTicket.contourPoints.length >= 6) {
          const organ = segmentMeshes.find(
            m => m.name === currentTicket.componentId || m.name.toLowerCase() === currentTicket.componentId?.toLowerCase()
          );
          if (organ) {
            targetOrgan = organ;
            organ.updateMatrixWorld(true);
            const localBox = new THREE.Box3();
            for (let i = 0; i < currentTicket.contourPoints.length; i += 3) {
              localBox.expandByPoint(new THREE.Vector3(
                currentTicket.contourPoints[i],
                currentTicket.contourPoints[i + 1],
                currentTicket.contourPoints[i + 2]
              ));
            }
            if (!localBox.isEmpty()) {
              localBox.applyMatrix4(organ.matrixWorld);
              targetBox = localBox;
            }
          }
        }

        // Priority 1c: If anchorPoint is available
        if (!targetBox && currentTicket.anchorPoint) {
          const ap = currentTicket.anchorPoint;
          const ax = ap.x ?? ap[0] ?? 0;
          const ay = ap.y ?? ap[1] ?? 0;
          const az = ap.z ?? ap[2] ?? 0;
          const pt = new THREE.Vector3(ax, ay, az);
          const organ = segmentMeshes.find(
            m => m.name === currentTicket.componentId || m.name.toLowerCase() === currentTicket.componentId?.toLowerCase()
          );
          targetOrgan = organ;
          // If pt is in local space (magnitude > 1), convert to world space
          if (organ && (Math.abs(ax) > 1 || Math.abs(ay) > 1 || Math.abs(az) > 1)) {
            organ.updateMatrixWorld(true);
            pt.applyMatrix4(organ.matrixWorld);
          }
          const b = new THREE.Box3();
          b.setFromCenterAndSize(pt, new THREE.Vector3(0.04, 0.04, 0.04));
          targetBox = b;
        }

        // If an annotation bounding box was found, zoom tightly into the annotation area!
        if (targetBox) {
          zoomToBox(targetBox, targetOrgan);
          return;
        }

        // Priority 2: Fall back to organ mesh bounding box
        const segment = segmentMeshes.find(
          m => m.name === currentTicket.componentId || m.name.toLowerCase() === currentTicket.componentId?.toLowerCase()
        );
        if (segment) {
          zoomToMesh(segment);
        }
      } else if (currentComp) {
        const segment = segmentMeshes.find(
          m => m.name === currentComp || m.name.toLowerCase() === currentComp.toLowerCase()
        );
        if (segment) {
          zoomToMesh(segment);
        }
      } else {
        resetCameraView();
      }
    };

    focusCameraRef.current = focusCamera;
    focusCamera(activeTicket, activeComponentId);

    let hoveredMesh = null;

    const handleMouseLeave = () => {
      mouse.set(999, 999);
    };

    const updateHoverState = () => {
      if (isDrawModeRef.current) {
        currentMount.style.cursor = 'crosshair';
        return;
      }

      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(segmentMeshes, false);
      
      let currentHoveredMesh = null;
      if (intersects.length > 0 && !isMovingCamera) {
        const topIntersect = intersects[0].object;
        const isSelected = topIntersect.name === activeComponentIdRef.current || 
          (activeTicketRef.current && activeTicketRef.current.componentId === topIntersect.name);
        
        if (!isSelected) {
          currentHoveredMesh = topIntersect;
        }
      }

      if (currentHoveredMesh !== lastHoveredMesh) {
        if (lastHoveredMesh) {
          const wasSelected = lastHoveredMesh.name === activeComponentIdRef.current || 
            (activeTicketRef.current && activeTicketRef.current.componentId === lastHoveredMesh.name);
          if (!wasSelected) {
            if (lastHoveredMesh.userData.wireframe) {
              lastHoveredMesh.userData.wireframe.visible = false;
            }
            if (lastHoveredMesh.userData.originalEmissive) {
              lastHoveredMesh.material.emissive.copy(lastHoveredMesh.userData.originalEmissive);
              lastHoveredMesh.material.emissiveIntensity = lastHoveredMesh.userData.originalEmissiveIntensity;
            }
          }
        }
        if (currentHoveredMesh) {
          if (currentHoveredMesh.userData.wireframe) {
            currentHoveredMesh.userData.wireframe.visible = true;
            currentHoveredMesh.userData.wireframe.material.color.setHex(0x000000);
            currentHoveredMesh.userData.wireframe.material.opacity = 0.9;
          }
          currentHoveredMesh.material.emissive.setHex(0x38bdf8);
          currentHoveredMesh.material.emissiveIntensity = 0.25;
        }
        lastHoveredMesh = currentHoveredMesh;
      }

      // Toggle outer envelope mesh visibility: Hide completely when 3D Annotate mode is ON
      envelopeMeshes.forEach(envMesh => {
        envMesh.visible = !isDrawModeRef.current;
      });

      // 3. Selection & Focus Isolation Visibility Sync
      // activeTicketRef gives the ticket (componentId from firebase), activeComponentIdRef gives the raw mesh click name
      const activeSelectedComp = activeTicketRef.current
        ? activeTicketRef.current.componentId
        : activeComponentIdRef.current;
      
      const targetAlpha = activeSelectedComp
        ? activeSelectedComp.toLowerCase().replace(/[^a-z0-9]/g, '')
        : '';

      // Find ALL meshes that match the selected component (normalized alpha string match)
      const matchingMeshNames = new Set(
        segmentMeshes
          .filter(m => {
            if (!targetAlpha) return false;
            const mAlpha = m.name.toLowerCase().replace(/[^a-z0-9]/g, '');
            return (
              m.name === activeSelectedComp ||
              mAlpha === targetAlpha ||
              (mAlpha.length > 3 && targetAlpha.length > 3 && (
                mAlpha.includes(targetAlpha) || targetAlpha.includes(mAlpha)
              ))
            );
          })
          .map(m => m.name)
      );

      const hasMatchingMesh = matchingMeshNames.size > 0;

      segmentMeshes.forEach(mesh => {
        const isSelected = hasMatchingMesh && matchingMeshNames.has(mesh.name);
        const isHovered = currentHoveredMesh === mesh;

        // If Focus Solo is active and a matching mesh exists, hide all unselected meshes
        if (hasMatchingMesh && isFocusIsoRef.current) {
          mesh.visible = isSelected;
        } else {
          mesh.visible = true;
        }

        if (isSelected) {
          if (mesh.userData.wireframe) {
            mesh.userData.wireframe.visible = true;
            mesh.userData.wireframe.material.color.setHex(0x000000);
            mesh.userData.wireframe.material.opacity = 1.0;
          }
          mesh.material.emissive.setHex(0x06b6d4);
          mesh.material.emissiveIntensity = 0.35;
        } else if (!isHovered) {
          if (mesh.userData.wireframe) {
            mesh.userData.wireframe.visible = false;
          }
          if (mesh.userData.originalEmissive) {
            mesh.material.emissive.copy(mesh.userData.originalEmissive);
            mesh.material.emissiveIntensity = mesh.userData.originalEmissiveIntensity;
          }
        }
      });
    };

    domElement.addEventListener('pointerdown', handlePointerDown);
    domElement.addEventListener('pointermove', handlePointerMove);
    domElement.addEventListener('pointerup', handlePointerUp);
    domElement.addEventListener('pointercancel', handlePointerCancel);
    domElement.addEventListener('mouseleave', handleMouseLeave);
    window.addEventListener('keydown', handleKeyDown);

    let animationFrameId;
    let lastHoveredMesh = null;
    const clock = new THREE.Clock();

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      if (!activeComponentIdRef.current && !activeTicketRef.current && !isMovingCamera && !isDrawModeRef.current) {
        modelGroup.rotation.y = elapsed * 0.15;
      }

      updateHoverState();

      if (isMovingCamera) {
        controls.target.lerp(targetTarget, 0.08);
        camera.position.lerp(targetCameraPos, 0.08);
        if (camera.position.distanceTo(targetCameraPos) < 0.005 && controls.target.distanceTo(targetTarget) < 0.005) {
          controls.target.copy(targetTarget);
          camera.position.copy(targetCameraPos);
          isMovingCamera = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      if (!mountRef.current) return;
      const w = mountRef.current.clientWidth;
      const h = mountRef.current.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      greasePencil.updateResolution(w, h);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
      domElement.removeEventListener('pointerdown', handlePointerDown);
      domElement.removeEventListener('pointermove', handlePointerMove);
      domElement.removeEventListener('pointerup', handlePointerUp);
      domElement.removeEventListener('pointercancel', handlePointerCancel);
      domElement.removeEventListener('mouseleave', handleMouseLeave);
      controlsRef.current = null;
      if (currentMount && renderer.domElement && currentMount.contains(renderer.domElement)) {
        currentMount.removeChild(renderer.domElement);
      }
      
      greasePencil.clearAll();
      focusCameraRef.current = null;
      segmentMeshes.forEach(mesh => {
        mesh.geometry.dispose();
        if (mesh.userData?.wireframe) {
          mesh.userData.wireframe.geometry.dispose();
          mesh.userData.wireframe.material.dispose();
        }
      });
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    if (updatePatientROIsRef.current) {
      updatePatientROIsRef.current(tickets, activeTicket);
    }
  }, [tickets, activeTicket]);

  const prevFocusRef = useRef({ ticketId: null, compId: null });

  useEffect(() => {
    const currentTicketId = activeTicket?.interaction_id || null;
    const currentCompId = activeComponentId || null;

    if (
      currentTicketId !== prevFocusRef.current.ticketId ||
      currentCompId !== prevFocusRef.current.compId
    ) {
      prevFocusRef.current = { ticketId: currentTicketId, compId: currentCompId };
      if (focusCameraRef.current) {
        focusCameraRef.current(activeTicket, activeComponentId);
      }
    }
  }, [activeTicket, activeComponentId]);

  return (
    <div className="relative w-full h-full bg-[#11141c] flex-1">
      <div ref={mountRef} className="w-full h-full absolute inset-0 outline-none" />

      {/* Floating Canvas Mode Instructions */}
      <div className="absolute bottom-5 left-5 pointer-events-none select-none flex flex-col gap-1.5 bg-[#141822]/95 p-3 rounded-xl border border-[#252b3b] shadow-lg max-w-[240px]">
        <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider font-mono mb-0.5">
          Viewport: {isPatientAnnotateMode ? 'Patient XR Annotate' : isDrawMode ? '3D Annotate' : 'Diagnostic Orbit'}
        </div>
        {isPatientAnnotateMode ? (
          <>
            <div className="flex items-center gap-2 text-xs text-blue-400 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
              <span>Left Drag: Draw Patient Contour</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
              <span>Close loop to capture ROI</span>
            </div>
          </>
        ) : isDrawMode ? (
          <>
            <div className="flex items-center gap-2 text-xs text-amber-400 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              <span>Left Drag: Draw Surgical Contour</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
              <span>Escape: Cancel Stroke / Reset View</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
              <span>Undo: Ctrl+Z | Redo: Ctrl+Y</span>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
              <span>Left Click: Orbit Camera / Select ROI</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
              <span>Scroll: Zoom In/Out</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
              <span>Escape: Reset View</span>
            </div>
          </>
        )}
      </div>

      {/* 3D Clinical Annotation Control Toolbar Overlay */}
      <div className="absolute top-4 right-4 select-none flex items-center gap-2">
        <div className="bg-[#141822]/95 p-1.5 rounded-xl border border-[#252b3b] flex items-center gap-2 shadow-xl">
          {/* Mode Switcher */}
          <div className="flex items-center bg-[#1a1f2c] p-1 rounded-lg border border-[#262d3e]">
            <button
              onClick={() => setIsDrawMode(false)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                !isDrawMode ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Orbit View</span>
            </button>
            <button
              onClick={() => setIsDrawMode(true)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                isDrawMode ? 'bg-amber-600 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>3D Annotate</span>
            </button>
          </div>

          {/* Focus Isolation Mode Toggle */}
          <button
            onClick={() => setIsFocusIso(!isFocusIso)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer ${
              isFocusIso 
                ? 'bg-blue-950/80 border-blue-500/40 text-blue-300 shadow-sm' 
                : 'bg-[#1a1f2c] border-[#262d3e] text-slate-400 hover:text-slate-200'
            }`}
            title={isFocusIso ? "Focus Solo ON: Isolates active organ" : "Full Scene: Displays all abdominal organs"}
          >
            <Focus className={`w-3.5 h-3.5 ${isFocusIso ? 'text-blue-400' : 'text-slate-500'}`} />
            <span>{isFocusIso ? 'Focus Solo' : 'Full Scene'}</span>
          </button>

          {/* Mark Type Palette (Active only in Draw Mode) */}
          {isDrawMode && (
            <div className="flex items-center gap-1 bg-[#1a1f2c] p-1 rounded-lg border border-[#262d3e]">
              {Object.keys(MARK_TYPES).map((key) => {
                const mark = MARK_TYPES[key];
                const isSelected = selectedMarkType === key;
                return (
                  <button
                    key={key}
                    onClick={() => setSelectedMarkType(key)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                      isSelected ? `${mark.cssColor} text-white shadow-sm font-semibold` : 'text-slate-400 hover:bg-white/5'
                    }`}
                    title={`Select ${mark.label} Mark`}
                  >
                    <span className={`w-2 h-2 rounded-full ${mark.cssColor}`} />
                    <span>{key}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Undo / Redo */}
          {isDrawMode && (
            <div className="flex items-center gap-1">
              <button
                onClick={() => { if (undoStrokeRef.current) undoStrokeRef.current(); }}
                disabled={activeStrokeCount === 0}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#1a1f2c] hover:bg-[#222838] border border-[#262d3e] text-slate-300 text-xs font-medium transition-all cursor-pointer active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
                title="Undo last stroke (Ctrl+Z)"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => { if (redoStrokeRef.current) redoStrokeRef.current(); }}
                disabled={redoCount === 0}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#1a1f2c] hover:bg-[#222838] border border-[#262d3e] text-slate-300 text-xs font-medium transition-all cursor-pointer active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
                title="Redo stroke (Ctrl+Y)"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Clear All Strokes */}
          {activeStrokeCount > 0 && (
            <button
              onClick={() => { if (clearAnnotationsRef.current) clearAnnotationsRef.current(); }}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/30 text-rose-300 text-xs font-medium transition-all cursor-pointer active:scale-95"
              title="Clear all 3D strokes"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-400" />
              <span>Clear ({activeStrokeCount})</span>
            </button>
          )}

        </div>
      </div>

      {/* Floating Active Node Badge & Reset View Button */}
      <div className="absolute top-4 left-4 flex items-center gap-2 select-none">
        {(activeComponentId || activeTicket) ? (
          <>
            <div className="bg-[#141822]/95 py-2 px-3 rounded-lg border border-[#252b3b] text-xs font-medium flex items-center gap-2 shadow-md">
              <span className="w-2 h-2 rounded-full bg-blue-400" />
              <span className="text-slate-400">Inspecting:</span>
              <span className="text-slate-100 font-mono font-semibold uppercase">
                {activeTicket ? activeTicket.componentId : activeComponentId}
              </span>
            </div>
            <button
              onClick={onResetView}
              className="bg-[#141822]/95 hover:bg-[#1f2536] py-2 px-3 rounded-lg border border-[#252b3b] text-xs font-medium text-slate-200 flex items-center gap-1.5 shadow-md transition-all active:scale-95 cursor-pointer"
              title="Exit current organ selection and reset camera view"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
              <span>Reset View</span>
            </button>
          </>
        ) : (
          <button
            onClick={onResetView}
            className="bg-[#141822]/95 hover:bg-[#1f2536] py-2 px-3 rounded-lg border border-[#252b3b] text-xs font-medium text-slate-300 flex items-center gap-1.5 shadow-md transition-all active:scale-95 cursor-pointer"
            title="Reset camera view to default orientation"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
            <span>Reset View</span>
          </button>
        )}
      </div>
    </div>
  );
}

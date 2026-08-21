import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export default function ThreeCanvas({ tickets, activeTicket, onSelectTicket, activeComponentId, onSelectComponent }) {
  const mountRef = useRef(null);
  
  // Refs to allow external useEffects to trigger internal routines without rebuilding the canvas
  const updatePinsRef = useRef(null);
  const focusCameraRef = useRef(null);

  // Keep latest props in refs for the Three.js loop to consume reactively
  const activeTicketRef = useRef(activeTicket);
  const activeComponentIdRef = useRef(activeComponentId);

  useEffect(() => { activeTicketRef.current = activeTicket; }, [activeTicket]);
  useEffect(() => { activeComponentIdRef.current = activeComponentId; }, [activeComponentId]);

  useEffect(() => {
    const currentMount = mountRef.current;
    if (!currentMount) return;

    // ----------------------------------------
    // SCENE & CAMERA SETUP
    // ----------------------------------------
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070a13');
    scene.fog = new THREE.FogExp2('#070a13', 0.12);

    const camera = new THREE.PerspectiveCamera(
      45, 
      currentMount.clientWidth / currentMount.clientHeight, 
      0.05, 
      100
    );
    camera.position.set(0, 0.4, 0.9); // Adjusted camera start position for abdominal model scale

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(currentMount.clientWidth, currentMount.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    currentMount.appendChild(renderer.domElement);

    // ----------------------------------------
    // LIGHTS
    // ----------------------------------------
    const ambientLight = new THREE.AmbientLight('#18223f', 1.5);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight('#ffffff', 2.5);
    dirLight.position.set(2, 4, 3);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    dirLight.shadow.bias = -0.0005;
    scene.add(dirLight);

    const pointLight = new THREE.PointLight('#06b6d4', 3, 5);
    pointLight.position.set(0, 0, 1);
    scene.add(pointLight);

    // Grid Floor
    const gridHelper = new THREE.GridHelper(10, 20, '#1e293b', '#0f172a');
    gridHelper.position.y = -0.4;
    scene.add(gridHelper);

    // ----------------------------------------
    // MATERIALS CONFIGURATION
    // ----------------------------------------
    const baseMaterial = new THREE.MeshStandardMaterial({
      color: 0x2e3b52,
      roughness: 0.3,
      metalness: 0.5,
      transparent: false,
      opacity: 1.0,
    });

    const hoverMaterial = new THREE.MeshStandardMaterial({
      color: 0x0e7490,
      roughness: 0.1,
      metalness: 0.8,
      transparent: false,
      opacity: 1.0,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.25
    });

    const activeMaterial = new THREE.MeshStandardMaterial({
      color: 0x0891b2,
      roughness: 0.1,
      metalness: 0.8,
      transparent: false,
      opacity: 1.0,
      emissive: 0x0891b2,
      emissiveIntensity: 0.4
    });

    // ----------------------------------------
    // REAL 3D ABDOMINAL MODEL LOADER
    // ----------------------------------------
    const modelGroup = new THREE.Group();
    scene.add(modelGroup);
    
    const segmentMeshes = [];

    const gltfLoader = new GLTFLoader();
    gltfLoader.load(
      "/AbdominalRoot.glb",
      (gltf) => {
        console.log("[ThreeCanvas] Model loaded successfully:", gltf);
        const importedScene = gltf.scene;

        // Calculate bounding box for auto-scaling and centering
        const box = new THREE.Box3().setFromObject(importedScene);
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        box.getCenter(center);
        box.getSize(size);

        console.log("[ThreeCanvas] Model Bounding Box Center:", center);
        console.log("[ThreeCanvas] Model Bounding Box Size:", size);

        // Center the model in local group space
        importedScene.position.sub(center);

        // Scale to standard viewing size (normalize max dimension to 0.45 units)
        const maxDim = Math.max(size.x, size.y, size.z);
        if (maxDim > 0) {
          const scaleFactor = 0.45 / maxDim;
          importedScene.scale.set(scaleFactor, scaleFactor, scaleFactor);
          console.log("[ThreeCanvas] Applied auto-scale factor:", scaleFactor);
        }

        // Traverse imported scene to collect and setup meshes
        importedScene.traverse((child) => {
          if (child.isMesh) {
            // Preserve original emissive state for in-place highlight (no material swap)
            const mat = child.material;
            child.userData.originalEmissive = mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000);
            child.userData.originalEmissiveIntensity = mat.emissiveIntensity ?? 0;
            child.castShadow = true;
            child.receiveShadow = true;
            
            // Check if this is the outer envelope shell
            if (child.name.toLowerCase().includes("envelope") || child.name.toLowerCase().includes("body")) {
              // Make outer skin faint and completely non-interactable (do not register to segmentMeshes)
              child.material.transparent = true;
              child.material.opacity = 0.15;
              child.material.depthWrite = false; // Prevent WebGL sorting clipping
              child.material.metalness = 0.1;
              child.material.roughness = 0.8;
              
              // Add a very subtle outline outline helper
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
              return;
            }

            // Register mesh for interaction
            segmentMeshes.push(child);

            // Add wireframe helper — hidden by default, shown only on hover/select
            const wireframeGeom = new THREE.EdgesGeometry(child.geometry);
            const wireMaterial = new THREE.LineBasicMaterial({ 
              color: 0x06b6d4, 
              transparent: true, 
              opacity: 0.7
            });
            const wireframe = new THREE.LineSegments(wireframeGeom, wireMaterial);
            wireframe.raycast = () => {};
            wireframe.visible = false;
            child.add(wireframe);
            child.userData.wireframe = wireframe;

            console.log(`[ThreeCanvas] Registered segment mesh: ${child.name}`);
          }
        });

        // Add the centered & scaled scene to model group
        modelGroup.add(importedScene);

        // Auto-focus pins now that model is loaded
        updatePins(tickets, activeTicket);
        focusCamera(activeTicket, activeComponentId);
      },
      (xhr) => {
        console.log(`[ThreeCanvas] Loading model: ${(xhr.loaded / xhr.total * 100).toFixed(0)}%`);
      },
      (error) => {
        console.error("[ThreeCanvas] Error loading model GLB:", error);
      }
    );

    // ----------------------------------------
    // ORBIT CONTROLS
    // ----------------------------------------
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2 + 0.1;
    controls.minDistance = 0.3;
    controls.maxDistance = 5;
    controls.target.set(0, 0, 0);

    // ----------------------------------------
    // GLOW PINS (QUERY MARKERS)
    // ----------------------------------------
    const pinsGroup = new THREE.Group();
    scene.add(pinsGroup);

    const pinGeometry = new THREE.SphereGeometry(0.012, 16, 16); // Scaled down for real model size
    
    // Updates annotation pins. Called reactively when tickets or selections change.
    const updatePins = (currentTickets, currentActiveTicket) => {
      // Clear previous pins safely
      while(pinsGroup.children.length > 0){
        const obj = pinsGroup.children[0];
        pinsGroup.remove(obj);
      }

      currentTickets.forEach(ticket => {
        // Find matching mesh inside our loaded model
        const segment = segmentMeshes.find(m => m.name === ticket.componentId || m.name.toLowerCase() === ticket.componentId?.toLowerCase());
        if (!segment) return;

        const color = ticket.status === 'pending' ? 0xef4444 : 0x10b981;
        const isCurrentActive = currentActiveTicket?.interaction_id === ticket.interaction_id;
        
        const pinMat = new THREE.MeshBasicMaterial({ color: color });
        const pinMesh = new THREE.Mesh(pinGeometry, pinMat);
        
        // Resolve coordinates
        const xOffset = ticket.coordinates?.x || 0;
        const yOffset = ticket.coordinates?.y || 0;
        // Flip Z-axis to convert from Unity left-handed space to Three.js right-handed space
        const zOffset = -(ticket.coordinates?.z || 0);

        // Get segment world position
        const targetWorldPos = new THREE.Vector3();
        segment.getWorldPosition(targetWorldPos);

        // Scale offsets to match model scaling factor
        const modelScale = modelGroup.children[0]?.scale.x || 1.0;

        // Position pin relative to segment's world position
        pinMesh.position.set(
          targetWorldPos.x + xOffset * modelScale,
          targetWorldPos.y + yOffset * modelScale,
          targetWorldPos.z + zOffset * modelScale
        );

        pinMesh.userData = {
          type: 'pin',
          ticket: ticket
        };

        if (isCurrentActive) {
          const haloGeom = new THREE.SphereGeometry(0.024, 16, 16);
          const haloMat = new THREE.MeshBasicMaterial({
            color: color,
            transparent: true,
            opacity: 0.25
          });
          const halo = new THREE.Mesh(haloGeom, haloMat);
          pinMesh.add(halo);
          pinMesh.scale.set(1.2, 1.2, 1.2);
        }

        pinsGroup.add(pinMesh);
      });
    };

    // Store reference to function so React useEffects can trigger it
    updatePinsRef.current = (latestTickets, latestActiveTicket) => {
      updatePins(latestTickets || [], latestActiveTicket || null);
    };

    // Initial load of pins
    updatePins(tickets, activeTicket);

    // ----------------------------------------
    // INTERACTION & RAYCASTING
    // ----------------------------------------
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const handleMouseMove = (event) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    };

    let startX = 0;
    let startY = 0;

    const handleMouseDown = (event) => {
      startX = event.clientX;
      startY = event.clientY;
    };

    const handleMouseUp = (event) => {
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      const distance = Math.sqrt(dx * dx + dy * dy);

      // If mouse moved more than 5 pixels, consider it a camera drag (orbit), not a click
      if (distance > 5) return;

      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      
      // Check Pin clicks
      const pinIntersects = raycaster.intersectObjects(pinsGroup.children, true);
      if (pinIntersects.length > 0) {
        const pin = pinIntersects[0].object.userData.type === 'pin' 
          ? pinIntersects[0].object 
          : pinIntersects[0].object.parent;
          
        if (pin && pin.userData.ticket) {
          onSelectTicket(pin.userData.ticket);
          return;
        }
      }

      // Check Segment clicks
      const intersects = raycaster.intersectObjects(segmentMeshes);
      if (intersects.length > 0) {
        onSelectComponent(intersects[0].object.name);
      }
    };

    // Camera target interpolation parameters
    const targetTarget = new THREE.Vector3(0, 0, 0);
    const targetCameraPos = new THREE.Vector3(0, 2, 5);
    let isMovingCamera = false;

    const smoothCameraTarget = (pos) => {
      targetTarget.copy(pos);
      targetCameraPos.set(pos.x + 1.5, pos.y + 1.0, pos.z + 3.0);
      isMovingCamera = true;
    };

    // Focus Camera route - triggered reactively
    const focusCamera = (currentTicket, currentComp) => {
      if (currentTicket) {
        const segment = segmentMeshes.find(m => m.name === currentTicket.componentId || m.name.toLowerCase() === currentTicket.componentId?.toLowerCase());
        if (segment) {
          const worldPos = new THREE.Vector3();
          segment.getWorldPosition(worldPos);
          
          const modelScale = modelGroup.children[0]?.scale.x || 1.0;
          const pinPos = new THREE.Vector3(
            worldPos.x + (currentTicket.coordinates?.x || 0) * modelScale,
            worldPos.y + (currentTicket.coordinates?.y || 0) * modelScale,
            worldPos.z + (-(currentTicket.coordinates?.z || 0)) * modelScale
          );
          smoothCameraTarget(pinPos);
        }
      } else if (currentComp) {
        const segment = segmentMeshes.find(m => m.name === currentComp || m.name.toLowerCase() === currentComp.toLowerCase());
        if (segment) {
          const worldPos = new THREE.Vector3();
          segment.getWorldPosition(worldPos);
          smoothCameraTarget(worldPos);
        }
      }
    };

    focusCameraRef.current = focusCamera;
    
    // Initial focus setup
    focusCamera(activeTicket, activeComponentId);

    const handleMouseLeave = () => {
      mouse.set(999, 999);
    };

    // Event listeners
    currentMount.addEventListener('mousemove', handleMouseMove);
    currentMount.addEventListener('mouseleave', handleMouseLeave);
    currentMount.addEventListener('mousedown', handleMouseDown);
    currentMount.addEventListener('mouseup', handleMouseUp);

    // ----------------------------------------
    // ANIMATION & RENDER LOOP (SILKY SMOOTH)
    // ----------------------------------------
    const clock = new THREE.Clock();
    let animationFrameId;
    let lastHoveredMesh = null; // Tracks previous hover for event-driven material updates

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);

      const elapsed = clock.getElapsedTime();

      // Idle Rotation (Only rotates when no specific element is focused)
      if (!activeComponentIdRef.current && !activeTicketRef.current && !isMovingCamera) {
        modelGroup.rotation.y = elapsed * 0.15;
        pinsGroup.rotation.y = elapsed * 0.15;
      } else {
        modelGroup.rotation.y = THREE.MathUtils.lerp(modelGroup.rotation.y, 0, 0.05);
        pinsGroup.rotation.y = THREE.MathUtils.lerp(pinsGroup.rotation.y, 0, 0.05);
      }

      // 1. Raycast for Hovering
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

      // 2. Event-driven hover sync — emissive glow only (no wireframe overlay on hover)
      if (currentHoveredMesh !== lastHoveredMesh) {
        // Restore previous hovered mesh
        if (lastHoveredMesh) {
          const wasSelected = lastHoveredMesh.name === activeComponentIdRef.current || 
            (activeTicketRef.current && activeTicketRef.current.componentId === lastHoveredMesh.name);
          if (!wasSelected) {
            lastHoveredMesh.material.emissive.copy(lastHoveredMesh.userData.originalEmissive);
            lastHoveredMesh.material.emissiveIntensity = lastHoveredMesh.userData.originalEmissiveIntensity;
          }
        }
        // Apply emissive glow to newly hovered mesh
        if (currentHoveredMesh) {
          currentHoveredMesh.material.emissive.setHex(0x0891b2);
          currentHoveredMesh.material.emissiveIntensity = 0.6;
        }
        lastHoveredMesh = currentHoveredMesh;
      }

      // 3. Selection state sync (React-driven, check each frame for changes)
      segmentMeshes.forEach(mesh => {
        const isSelected = mesh.name === activeComponentIdRef.current || 
          (activeTicketRef.current && activeTicketRef.current.componentId === mesh.name);
        const isHovered = currentHoveredMesh === mesh;
        if (isSelected) {
          // Strong cyan emissive glow for selected state
          mesh.material.emissive.setHex(0x06b6d4);
          mesh.material.emissiveIntensity = 0.85;
        } else if (!isHovered) {
          // Restore any mesh that was de-selected but isn't hovered
          if (mesh.material.emissiveIntensity === 0.85) {
            mesh.material.emissive.copy(mesh.userData.originalEmissive);
            mesh.material.emissiveIntensity = mesh.userData.originalEmissiveIntensity;
          }
        }
      });

      // Float pins up and down gently
      pinsGroup.children.forEach((pin, i) => {
        pin.position.y += Math.sin(elapsed * 3 + i) * 0.0006;
      });

      // Smooth Camera Transition Lerp
      if (isMovingCamera) {
        controls.target.lerp(targetTarget, 0.08);
        camera.position.lerp(targetCameraPos, 0.08);
        if (camera.position.distanceTo(targetCameraPos) < 0.02) {
          isMovingCamera = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };

    animate();

    // ----------------------------------------
    // RESIZE HANDLER
    // ----------------------------------------
    const handleResize = () => {
      if (!mountRef.current) return;
      camera.aspect = mountRef.current.clientWidth / mountRef.current.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mountRef.current.clientWidth, mountRef.current.clientHeight);
    };

    window.addEventListener('resize', handleResize);

    // ----------------------------------------
    // CLEANUP
    // ----------------------------------------
    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      if (currentMount) {
        currentMount.removeEventListener('mousemove', handleMouseMove);
        currentMount.removeEventListener('mouseleave', handleMouseLeave);
        currentMount.removeEventListener('mousedown', handleMouseDown);
        currentMount.removeEventListener('mouseup', handleMouseUp);
        currentMount.removeChild(renderer.domElement);
      }
      
      updatePinsRef.current = null;
      focusCameraRef.current = null;

      // Dispose resources to prevent GPU memory leaks
      baseMaterial.dispose();
      pinGeometry.dispose();
      segmentMeshes.forEach(mesh => {
        mesh.geometry.dispose();
        mesh.userData.wireframe.geometry.dispose();
        mesh.userData.wireframe.material.dispose();
      });
      controls.dispose();
      renderer.dispose();
    };
  }, [onSelectTicket, onSelectComponent]);

  // Reactive updates triggered from changes in React state, bypassing polling intervals
  useEffect(() => {
    if (updatePinsRef.current) {
      updatePinsRef.current(tickets, activeTicket);
    }
  }, [tickets, activeTicket]);

  useEffect(() => {
    if (focusCameraRef.current) {
      focusCameraRef.current(activeTicket, activeComponentId);
    }
  }, [activeTicket, activeComponentId]);

  return (
    <div className="relative w-full h-full bg-[#070a13] flex-1">
      <div ref={mountRef} className="w-full h-full absolute inset-0 outline-none" />

      {/* Floating Canvas UI Controls overlay */}
      <div className="absolute bottom-5 left-5 pointer-events-none select-none flex flex-col gap-1.5 glass-panel p-3.5 rounded-xl border border-white/5 max-w-[240px]">
        <div className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-1">Canvas Instructions</div>
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
          <span>Left Click: Orbit Camera</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
          <span>Scroll: Zoom In/Out</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
          <span>Right Click: Pan Canvas</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
          <span>Click Segments & Pins to focus</span>
        </div>
      </div>

      {/* Floating Active Node Badge */}
      {(activeComponentId || activeTicket) && (
        <div className="absolute top-5 left-5 glass-panel py-2 px-3.5 rounded-xl border border-white/5 text-xs font-semibold flex items-center gap-2 shadow-lg glow-cyan animate-fade-in">
          <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 glow-cyan animate-pulse" />
          <span className="text-slate-400">Inspecting:</span>
          <span className="text-cyan-400 font-mono">
            {activeTicket ? activeTicket.componentId : activeComponentId}
          </span>
        </div>
      )}
    </div>
  );
}

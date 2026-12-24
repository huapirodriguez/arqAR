import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  DoorOpen,
  Footprints,
  Layers,
  Lock,
  Maximize2,
  RotateCcw,
  Sun,
  Unlock,
  Image as ImageIcon,
  AlertCircle,
} from 'lucide-react';
import { LOT_BACKDROP_URL } from '../data/experiences';
import type { ArExperience } from '../utils/experiencesHelper';
import { computeGroundingOffset } from '../utils/experiencesHelper';
import { computeSunState, SOLAR_MAX_HOUR, SOLAR_MIN_HOUR } from '../utils/solarMath';
import {
  bindImportedGlbLayers,
  buildHouseModel,
  disposeObject3D,
  type HouseLayerRefs,
  type RoomWaypoint,
} from '../three/buildHouseModel';
import { buildFloorplanModel } from '../three/buildFloorplanModel';
import { loadLocalGlbFile } from '../data/localModelsDb';

interface ArViewfinderProps {
  experience: ArExperience;
  onBack: () => void;
  startPlaced?: boolean;
}

type ActiveTool = 'none' | 'sun' | 'layers';
type ScaleMode = '1:1' | '1:25';

function detectSoftwareGl(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const name = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(name);
  } catch {
    return false;
  }
}

export function ArViewfinder({
  experience,
  onBack,
  startPlaced = false,
}: ArViewfinderProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const backdropImgRef = useRef<HTMLImageElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [bgMode, setBgMode] = useState<'terrain' | 'camera'>('terrain');
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const [isPlaced, setIsPlaced] = useState(startPlaced);
  const [isLocked, setIsLocked] = useState(false);
  const [scaleMode, setScaleMode] = useState<ScaleMode>(experience.defaultScaleMode);
  const [pinchFactor, setPinchFactor] = useState(1);
  const [heightOffset, setHeightOffset] = useState(0);
  const [solarHour, setSolarHour] = useState(15.2);
  const [northOffset, setNorthOffset] = useState(25);
  const [activeTool, setActiveTool] = useState<ActiveTool>('none');
  const [dockExpanded, setDockExpanded] = useState(true);
  const [showRoof, setShowRoof] = useState(true);
  const [showFurniture, setShowFurniture] = useState(true);
  const [showStructure, setShowStructure] = useState(true);
  const [variant, setVariant] = useState<'A' | 'B'>('A');
  const [toast, setToast] = useState<string | null>(null);
  const [glbProgress, setGlbProgress] = useState<number | null>(experience.glbUrl ? 0 : null);
  const [glbError, setGlbError] = useState<string | null>(null);
  const [usingFallbackModel, setUsingFallbackModel] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [walkMode, setWalkMode] = useState(false);
  const [gyroActive, setGyroActive] = useState(false);
  const [waypoints, setWaypoints] = useState<RoomWaypoint[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);

  // Mirror state in refs for isolated Three.js effect
  const stateRef = useRef({
    isPlaced: startPlaced,
    isLocked: false,
    scaleMode: experience.defaultScaleMode,
    pinchFactor: 1,
    heightOffset: 0,
    solarHour: 15.2,
    northOffset: 25,
    showRoof: true,
    showFurniture: true,
    showStructure: true,
    variant: 'A' as 'A' | 'B',
    houseYaw: 0.42,
    walkMode: false,
    walkPos: { x: 0, y: 1.9, z: 2.2 },
    walkYaw: 0,
    walkPitch: -0.06,
  });

  useEffect(() => {
    stateRef.current.isPlaced = isPlaced;
    stateRef.current.isLocked = isLocked;
    stateRef.current.scaleMode = scaleMode;
    stateRef.current.pinchFactor = pinchFactor;
    stateRef.current.heightOffset = heightOffset;
    stateRef.current.solarHour = solarHour;
    stateRef.current.northOffset = northOffset;
    stateRef.current.showRoof = showRoof;
    stateRef.current.showFurniture = showFurniture;
    stateRef.current.showStructure = showStructure;
    stateRef.current.variant = variant;
    stateRef.current.walkMode = walkMode;
  }, [isPlaced, isLocked, scaleMode, pinchFactor, heightOffset, solarHour, northOffset, showRoof, showFurniture, showStructure, variant, walkMode]);

  const engineRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    stage: THREE.Group;
    reticle: THREE.Group;
    sunLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    layers: HouseLayerRefs | null;
    isSoftwareGl: boolean;
    requestRender: () => void;
    applySceneState: () => void;
    swapModel: (refs: HouseLayerRefs) => void;
  } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const enableCamera = useCallback(async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraNotice('Cámara no disponible en este navegador; usando el terreno de muestra.');
      setBgMode('terrain');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraNotice(null);
      setBgMode('camera');
      showToast('Cámara trasera activa');
    } catch {
      setCameraNotice('Sin permiso de cámara: mostrando terreno real de ejemplo.');
      setBgMode('terrain');
    }
  }, [showToast]);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  // Isolated Three.js scene initialization (once)
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch {
      setWebglError('Este dispositivo no pudo inicializar el motor 3D WebGL.');
      return;
    }

    const isSoftwareGl = detectSoftwareGl(renderer);
    if (isSoftwareGl) {
      renderer.setPixelRatio(1);
    } else {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    }

    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = mount.clientWidth || window.innerWidth;
    const h = mount.clientHeight || window.innerHeight;
    renderer.setSize(w, h);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, w / Math.max(h, 1), 0.1, 180);
    camera.position.set(0, 6.2, 16.5);
    camera.lookAt(0, 1.5, 0);

    // PMREM Environment on every device (moderate intensity so directional sun defines crisp architectural planes)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.42;
    pmrem.dispose();

    // Lights: crisp warm sun + subtle cool sky/ground fill + interior room fill light
    const hemiLight = new THREE.HemisphereLight(0xd9e8ff, 0x3f4a37, 0.56);
    scene.add(hemiLight);

    const interiorLight = new THREE.PointLight(0xfff1d6, 0, 22, 1.2);
    interiorLight.position.set(0, 2.8, 0);
    scene.add(interiorLight);

    const sunLight = new THREE.DirectionalLight(0xfff0d1, 2.0);
    sunLight.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 2;
      sunLight.shadow.camera.far = 65;
      const d = 14;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.bias = -0.0005;
    }
    scene.add(sunLight);

    // Shadow catcher ground plane
    const shadowGeo = new THREE.PlaneGeometry(42, 42);
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.42 });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    // Soft radial contact shadow plane beneath house so it feels planted on both hardware & software WebGL
    const aoCanvas = document.createElement('canvas');
    aoCanvas.width = 256;
    aoCanvas.height = 256;
    const aoCtx = aoCanvas.getContext('2d');
    if (aoCtx) {
      const grad = aoCtx.createRadialGradient(128, 128, 18, 128, 128, 124);
      grad.addColorStop(0, 'rgba(6, 12, 8, 0.62)');
      grad.addColorStop(0.55, 'rgba(6, 12, 8, 0.32)');
      grad.addColorStop(1, 'rgba(6, 12, 8, 0)');
      aoCtx.fillStyle = grad;
      aoCtx.fillRect(0, 0, 256, 256);
    }
    const aoTex = new THREE.CanvasTexture(aoCanvas);
    const aoGeo = new THREE.PlaneGeometry(16, 14);
    const aoMat = new THREE.MeshBasicMaterial({
      map: aoTex,
      transparent: true,
      depthWrite: false,
    });
    const aoPlane = new THREE.Mesh(aoGeo, aoMat);
    aoPlane.rotation.x = -Math.PI / 2;
    aoPlane.position.y = 0.01;
    aoPlane.visible = stateRef.current.isPlaced;
    scene.add(aoPlane);

    // Subtle ground contact ring for pre-placement Vuforia View reticle
    const reticle = new THREE.Group();
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(1.7, 1.92, 48),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.02;
    reticle.add(outerRing);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.74, 32),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.025;
    reticle.add(innerRing);

    const centerDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.16, 20),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
    );
    centerDot.rotation.x = -Math.PI / 2;
    centerDot.position.y = 0.03;
    reticle.add(centerDot);
    scene.add(reticle);

    // Stage group (holds house model)
    const stage = new THREE.Group();
    scene.add(stage);

    // Coalesced render scheduler
    let disposed = false;
    let rafId: number | null = null;
    let pending = false;

    const doDraw = () => {
      if (disposed) return;
      renderer.render(scene, camera);
    };

    const requestRender = () => {
      if (disposed) return;
      if (isSoftwareGl) {
        if (pending) return;
        pending = true;
        rafId = requestAnimationFrame(() => {
          pending = false;
          rafId = null;
          doDraw();
        });
      } else {
        if (rafId !== null) return;
        rafId = requestAnimationFrame(() => {
          rafId = null;
          doDraw();
        });
      }
    };

    const applySceneState = () => {
      const s = stateRef.current;
      stage.visible = s.isPlaced;
      aoPlane.visible = s.isPlaced && !s.walkMode;
      reticle.visible = !s.isPlaced;

      const baseScale = s.walkMode ? 1.0 : s.scaleMode === '1:25' ? 0.52 : 1.0;
      const finalScale = s.walkMode ? 1.0 : Math.max(0.35, Math.min(1.85, baseScale * s.pinchFactor));
      stage.scale.setScalar(finalScale);
      stage.position.y = s.walkMode ? 0 : s.heightOffset;
      stage.rotation.y = s.walkMode ? 0 : s.houseYaw;
      aoPlane.scale.setScalar(finalScale * 1.15);
      aoPlane.position.y = s.heightOffset + 0.01;

      if (s.walkMode) {
        // Real 1:1 eye-level walk-through camera inside the house
        camera.fov = 64;
        camera.updateProjectionMatrix();
        camera.position.set(s.walkPos.x, s.walkPos.y, s.walkPos.z);
        const dirX = Math.sin(s.walkYaw) * Math.cos(s.walkPitch);
        const dirY = Math.sin(s.walkPitch);
        const dirZ = -Math.cos(s.walkYaw) * Math.cos(s.walkPitch);
        camera.lookAt(s.walkPos.x + dirX * 4, s.walkPos.y + dirY * 4, s.walkPos.z + dirZ * 4);
        // Move soft interior light with camera so bathrooms/bedrooms stay clearly illuminated
        interiorLight.position.set(s.walkPos.x, s.walkPos.y + 0.75, s.walkPos.z);
        interiorLight.intensity = 10.5;
        reticle.scale.setScalar(1);
      } else {
        camera.fov = 44;
        camera.updateProjectionMatrix();
        interiorLight.intensity = 0;

        // Horizon-matched perspective framing so Y=0 sits firmly in the green grass foreground below the treeline
        const aspect = Math.max(0.35, camera.aspect || 1);
        const isPortrait = aspect < 0.9;
        const portraitPullback = isPortrait ? Math.min(2.15, 0.9 / aspect + 0.32) : 1.0;
        const baseDist = s.scaleMode === '1:25' ? 18.5 : 23.0;
        const targetCamZ = baseDist * portraitPullback;
        const targetCamY = s.scaleMode === '1:25' ? 4.4 : 4.2;
        camera.position.set(0, targetCamY, targetCamZ);
        camera.lookAt(0, isPortrait ? 3.5 : 3.2, 0);
        reticle.scale.setScalar(isPortrait ? 1.45 : 1.05);
      }

      // Update solar lighting from shared math port of ArqSiteLighting.cs
      const sun = computeSunState(s.solarHour, s.northOffset);
      const elevRad = (sun.elevationDeg * Math.PI) / 180;
      const azimRad = (sun.azimuthDeg * Math.PI) / 180;
      const dist = 26;
      sunLight.position.set(
        Math.sin(azimRad) * Math.cos(elevRad) * dist,
        Math.sin(elevRad) * dist,
        Math.cos(azimRad) * Math.cos(elevRad) * dist
      );
      sunLight.color.set(sun.colorHex);
      sunLight.intensity = sun.intensity * (s.walkMode ? 1.35 : 1.85);
      hemiLight.intensity = sun.ambientIntensity * (s.walkMode ? 0.9 : 0.56);
      shadowMat.opacity = Math.max(0.24, Math.min(0.48, sun.sunFactor * 0.46));

      const layers = engineRef.current?.layers;
      if (layers) {
        for (const o of layers.roof) o.visible = s.showRoof;
        for (const o of layers.furniture) o.visible = s.showFurniture;
        for (const o of layers.structure) o.visible = s.showStructure;
        for (const o of layers.variantA) o.visible = s.variant === 'A';
        for (const o of layers.variantB) o.visible = s.variant === 'B';
      }

      requestRender();
    };

    const swapModel = (refs: HouseLayerRefs) => {
      const current = engineRef.current?.layers;
      if (current) {
        stage.remove(current.root);
        disposeObject3D(current.root);
      }
      stage.add(refs.root);
      if (engineRef.current) {
        engineRef.current.layers = refs;
      }
      const nextWps = refs.waypoints ?? [];
      setWaypoints(nextWps);
      if (nextWps.length > 0) {
        setActiveRoomId(nextWps[0].id);
      }
      applySceneState();
    };

    engineRef.current = {
      renderer,
      scene,
      camera,
      stage,
      reticle,
      sunLight,
      hemiLight,
      layers: null,
      isSoftwareGl,
      requestRender,
      applySceneState,
      swapModel,
    };

    // Build initial procedural model (drawn floorplan OR built-in architectural house)
    if (experience.floorplan) {
      const drawn = buildFloorplanModel(experience.floorplan, isSoftwareGl);
      swapModel(drawn);
    } else if (!experience.glbUrl && !experience.localGlbKey) {
      const initial = buildHouseModel(experience.houseType, isSoftwareGl);
      swapModel(initial);
    } else {
      applySceneState();
    }

    const onResize = () => {
      const nw = mount.clientWidth || window.innerWidth;
      const nh = mount.clientHeight || window.innerHeight;
      camera.aspect = nw / Math.max(nh, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      applySceneState();
    };
    window.addEventListener('resize', onResize);

    // Expose tiny test hook for Playwright checks
    (window as unknown as Record<string, unknown>).__arqarDebug = {
      setPlaced: (v: boolean) => {
        setIsPlaced(v);
      },
      enterRoom: (roomId: string) => {
        const wps = engineRef.current?.layers?.waypoints ?? [];
        const wp = wps.find((w) => w.id === roomId) ?? wps[0];
        if (!wp) return false;
        const dx = wp.lookAt[0] - wp.pos[0];
        const dy = wp.lookAt[1] - wp.pos[1];
        const dz = wp.lookAt[2] - wp.pos[2];
        const horiz = Math.hypot(dx, dz) || 0.001;
        stateRef.current.walkPos = { x: wp.pos[0], y: wp.pos[1], z: wp.pos[2] };
        stateRef.current.walkYaw = Math.atan2(dx, -dz);
        stateRef.current.walkPitch = Math.atan2(dy, horiz);
        stateRef.current.walkMode = true;
        setActiveRoomId(wp.id);
        setIsPlaced(true);
        setScaleMode('1:1');
        setWalkMode(true);
        engineRef.current?.applySceneState();
        return true;
      },
      getCameraState: () => ({
        isPlaced: stateRef.current.isPlaced,
        walkMode: stateRef.current.walkMode,
        walkPos: stateRef.current.walkPos,
        scaleMode: stateRef.current.scaleMode,
        yaw: stateRef.current.houseYaw,
        isSoftwareGl,
      }),
    };

    return () => {
      disposed = true;
      window.removeEventListener('resize', onResize);
      if (rafId !== null) cancelAnimationFrame(rafId);
      const cur = engineRef.current?.layers;
      if (cur) {
        stage.remove(cur.root);
        disposeObject3D(cur.root);
      }
      shadowGeo.dispose();
      shadowMat.dispose();
      aoGeo.dispose();
      aoMat.dispose();
      aoTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      engineRef.current = null;
      delete (window as unknown as Record<string, unknown>).__arqarDebug;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load offline IndexedDB .GLB model uploaded directly by the architect/MMO
  useEffect(() => {
    if (!experience.localGlbKey || usingFallbackModel) return;
    let cancelled = false;
    const loader = new GLTFLoader();
    setGlbProgress(20);
    setGlbError(null);

    loadLocalGlbFile(experience.localGlbKey)
      .then((buffer) => {
        if (cancelled) return;
        if (!buffer) {
          setGlbProgress(null);
          setGlbError('No encontramos este .GLB guardado en el dispositivo.');
          return;
        }
        setGlbProgress(65);
        loader.parse(
          buffer,
          '',
          (gltf) => {
            if (cancelled) {
              disposeObject3D(gltf.scene);
              return;
            }
            const root = gltf.scene;
            root.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(root);
            const size = box.getSize(new THREE.Vector3());
            const maxDim = Math.max(size.x, size.y, size.z, 0.001);
            const normScale = maxDim > 25 || maxDim < 1 ? 10.0 / maxDim : 1;
            root.scale.setScalar(normScale);
            root.updateMatrixWorld(true);

            const groundedBox = new THREE.Box3().setFromObject(root);
            const off = computeGroundingOffset({
              minX: groundedBox.min.x,
              maxX: groundedBox.max.x,
              minY: groundedBox.min.y,
              minZ: groundedBox.min.z,
              maxZ: groundedBox.max.z,
            });
            root.position.set(off.x, off.y, off.z);

            const layers = bindImportedGlbLayers(root);
            engineRef.current?.swapModel(layers);
            setGlbProgress(null);
            setIsPlaced(true);
            showToast('Modelo .GLB offline cargado');
          },
          () => {
            if (cancelled) return;
            setGlbProgress(null);
            setGlbError('El archivo .GLB no se pudo leer. Probá exportarlo nuevamente.');
          }
        );
      })
      .catch(() => {
        if (cancelled) return;
        setGlbProgress(null);
        setGlbError('Error leyendo el almacenamiento offline.');
      });

    return () => {
      cancelled = true;
    };
  }, [experience.localGlbKey, usingFallbackModel, showToast]);

  // Load external HTTPS .GLB model via GLTFLoader when provided
  useEffect(() => {
    if (!experience.glbUrl || experience.localGlbKey || usingFallbackModel) return;
    let cancelled = false;
    const loader = new GLTFLoader();
    setGlbProgress(0);
    setGlbError(null);

    loader.load(
      experience.glbUrl,
      (gltf) => {
        if (cancelled) {
          disposeObject3D(gltf.scene);
          return;
        }
        const root = gltf.scene;
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        // Normalize oversized/tiny scanned GLB files cleanly into AR viewport (~10m footprint)
        const targetSpan = 10.0;
        const normScale = maxDim > 25 || maxDim < 1 ? targetSpan / maxDim : 1;
        root.scale.setScalar(normScale);
        root.updateMatrixWorld(true);

        const groundedBox = new THREE.Box3().setFromObject(root);
        const off = computeGroundingOffset({
          minX: groundedBox.min.x,
          maxX: groundedBox.max.x,
          minY: groundedBox.min.y,
          minZ: groundedBox.min.z,
          maxZ: groundedBox.max.z,
        });
        root.position.set(off.x, off.y, off.z);

        const layers = bindImportedGlbLayers(root);
        engineRef.current?.swapModel(layers);
        setGlbProgress(null);
        setIsPlaced(true);
        showToast('Modelo .GLB cargado');
      },
      (progress) => {
        if (cancelled) return;
        if (progress.total > 0) {
          setGlbProgress(Math.min(100, Math.round((progress.loaded / progress.total) * 100)));
        }
      },
      () => {
        if (cancelled) return;
        setGlbProgress(null);
        setGlbError('No pudimos descargar el .GLB (CORS o sin conexión).');
      }
    );

    return () => {
      cancelled = true;
    };
  }, [experience.glbUrl, experience.localGlbKey, usingFallbackModel, showToast]);

  // Sync React controls to Three.js scene
  useEffect(() => {
    engineRef.current?.applySceneState();
  }, [isPlaced, isLocked, scaleMode, pinchFactor, heightOffset, solarHour, northOffset, showRoof, showFurniture, showStructure, variant, walkMode]);

  const jumpToRoom = useCallback(
    (wp: RoomWaypoint) => {
      const dx = wp.lookAt[0] - wp.pos[0];
      const dy = wp.lookAt[1] - wp.pos[1];
      const dz = wp.lookAt[2] - wp.pos[2];
      const horiz = Math.hypot(dx, dz) || 0.001;
      stateRef.current.walkPos = { x: wp.pos[0], y: wp.pos[1], z: wp.pos[2] };
      stateRef.current.walkYaw = Math.atan2(dx, -dz);
      stateRef.current.walkPitch = Math.atan2(dy, horiz);
      setActiveRoomId(wp.id);
      setIsPlaced(true);
      setScaleMode('1:1');
      setWalkMode(true);
      stateRef.current.walkMode = true;
      engineRef.current?.applySceneState();
      showToast(`Estás en: ${wp.label}`);
    },
    [showToast]
  );

  const toggleWalkMode = useCallback(() => {
    if (walkMode) {
      setWalkMode(false);
      setGyroActive(false);
      stateRef.current.walkMode = false;
      engineRef.current?.applySceneState();
      showToast('Vista exterior 1:1');
      return;
    }
    const wps = engineRef.current?.layers?.waypoints ?? waypoints;
    if (wps.length > 0) {
      jumpToRoom(wps[0]);
    } else {
      stateRef.current.walkPos = { x: 0, y: 1.9, z: 2.2 };
      stateRef.current.walkYaw = 0;
      stateRef.current.walkPitch = -0.05;
      setIsPlaced(true);
      setScaleMode('1:1');
      setWalkMode(true);
      stateRef.current.walkMode = true;
      engineRef.current?.applySceneState();
      showToast('Modo caminar dentro de la casa');
    }
  }, [walkMode, waypoints, jumpToRoom, showToast]);

  const walkStep = useCallback((forwardDelta: number, rightDelta: number) => {
    const s = stateRef.current;
    const fx = Math.sin(s.walkYaw);
    const fz = -Math.cos(s.walkYaw);
    const rx = Math.cos(s.walkYaw);
    const rz = Math.sin(s.walkYaw);
    s.walkPos.x += fx * forwardDelta + rx * rightDelta;
    s.walkPos.z += fz * forwardDelta + rz * rightDelta;
    engineRef.current?.applySceneState();
  }, []);

  // Desktop keyboard walking (WASD / Arrow keys)
  useEffect(() => {
    if (!walkMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') walkStep(0.6, 0);
      else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') walkStep(-0.6, 0);
      else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') walkStep(0, -0.55);
      else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') walkStep(0, 0.55);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [walkMode, walkStep]);

  // Real device gyroscope camera look (supports iOS 13+ permission prompt)
  useEffect(() => {
    if (!gyroActive || !walkMode) return;
    const onOrient = (e: DeviceOrientationEvent) => {
      if (typeof e.alpha !== 'number' || typeof e.beta !== 'number') return;
      stateRef.current.walkYaw = (-e.alpha * Math.PI) / 180;
      const pitchDeg = Math.max(-50, Math.min(45, e.beta - 90));
      stateRef.current.walkPitch = (pitchDeg * Math.PI) / 180;
      engineRef.current?.applySceneState();
    };
    window.addEventListener('deviceorientation', onOrient);
    return () => window.removeEventListener('deviceorientation', onOrient);
  }, [gyroActive, walkMode]);

  const toggleGyro = async () => {
    if (gyroActive) {
      setGyroActive(false);
      showToast('Giroscopio desactivado');
      return;
    }
    const devOrient = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devOrient.requestPermission === 'function') {
      try {
        const res = await devOrient.requestPermission();
        if (res !== 'granted') {
          showToast('Sin permiso de giroscopio: usá el dedo para mirar');
          return;
        }
      } catch {
        showToast('No se pudo activar el giroscopio');
        return;
      }
    }
    setGyroActive(true);
    showToast('Mové el teléfono para mirar alrededor');
  };

  const loadFallbackModel = () => {
    setUsingFallbackModel(true);
    setGlbError(null);
    const eng = engineRef.current;
    if (!eng) return;
    const built = buildHouseModel(experience.houseType, eng.isSoftwareGl);
    eng.swapModel(built);
    setIsPlaced(true);
    showToast('Mostrando modelo 3D de muestra');
  };

  // Pointer & touch gesture handlers (1-finger rotate Y or look around, 2-finger pinch scale, tap to place)
  const gestureRef = useRef<{
    pointers: Map<number, { x: number; y: number }>;
    moved: boolean;
    lastPinchDist: number | null;
  }>({
    pointers: new Map(),
    moved: false,
    lastPinchDist: null,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget && !(e.target instanceof HTMLCanvasElement)) return;
    gestureRef.current.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    gestureRef.current.moved = false;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (gestureRef.current.pointers.size === 2) {
      const pts = Array.from(gestureRef.current.pointers.values());
      gestureRef.current.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    const prev = g.pointers.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    if (Math.hypot(dx, dy) > 3) g.moved = true;
    g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (stateRef.current.walkMode) {
      if (g.pointers.size === 1) {
        stateRef.current.walkYaw -= dx * 0.0065;
        stateRef.current.walkPitch = Math.max(
          -0.9,
          Math.min(0.85, stateRef.current.walkPitch - dy * 0.005)
        );
        engineRef.current?.applySceneState();
      }
      return;
    }

    if (!stateRef.current.isPlaced || stateRef.current.isLocked) return;

    if (g.pointers.size === 1) {
      stateRef.current.houseYaw += dx * 0.0085;
      engineRef.current?.applySceneState();
    } else if (g.pointers.size === 2) {
      const pts = Array.from(g.pointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (g.lastPinchDist && g.lastPinchDist > 10) {
        const ratio = dist / g.lastPinchDist;
        setPinchFactor((f) => Math.max(0.45, Math.min(1.85, f * ratio)));
      }
      g.lastPinchDist = dist;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    const wasSingleTap = g.pointers.size === 1 && !g.moved;
    g.pointers.delete(e.pointerId);
    if (g.pointers.size < 2) g.lastPinchDist = null;
    if (wasSingleTap && !stateRef.current.isPlaced) {
      setIsPlaced(true);
      showToast('Casa ubicada sobre el terreno');
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (stateRef.current.walkMode) {
      walkStep(e.deltaY > 0 ? -0.75 : 0.75, 0);
      return;
    }
    if (!stateRef.current.isPlaced || stateRef.current.isLocked) return;
    const delta = e.deltaY > 0 ? 0.94 : 1.06;
    setPinchFactor((f) => Math.max(0.45, Math.min(1.85, f * delta)));
  };

  const handleReset = () => {
    setWalkMode(false);
    setGyroActive(false);
    setIsLocked(false);
    setPinchFactor(1);
    setHeightOffset(0);
    stateRef.current.houseYaw = 0.42;
    stateRef.current.walkMode = false;
    setIsPlaced(false);
    showToast('Tocá el terreno para reubicar');
  };

  // Real composite PNG snapshot (camera feed or lot backdrop + WebGL render)
  const handleSnapshot = () => {
    const eng = engineRef.current;
    if (!eng) return;
    const { renderer, scene, camera } = eng;
    const w = renderer.domElement.width || window.innerWidth;
    const h = renderer.domElement.height || window.innerHeight;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    const drawCover = (source: HTMLVideoElement | HTMLImageElement, sw: number, sh: number) => {
      if (!sw || !sh) return;
      const scale = Math.max(w / sw, h / sh);
      const dw = sw * scale;
      const dh = sh * scale;
      ctx.drawImage(source, (w - dw) / 2, (h - dh) / 2, dw, dh);
    };

    ctx.fillStyle = '#0B1220';
    ctx.fillRect(0, 0, w, h);

    if (bgMode === 'camera' && videoRef.current && videoRef.current.readyState >= 2) {
      drawCover(videoRef.current, videoRef.current.videoWidth, videoRef.current.videoHeight);
    } else if (backdropImgRef.current && backdropImgRef.current.complete) {
      drawCover(backdropImgRef.current, backdropImgRef.current.naturalWidth, backdropImgRef.current.naturalHeight);
    }

    // Synchronous render right before compositing WebGL canvas
    renderer.render(scene, camera);
    ctx.drawImage(renderer.domElement, 0, 0, w, h);

    // Minimal clean watermark in corner
    ctx.fillStyle = 'rgba(11, 18, 32, 0.72)';
    ctx.fillRect(16, h - 54, 240, 38);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`ARQ·AR · ${experience.name}`, 28, h - 30);

    const url = out.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = `ARQ-AR_${experience.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.png`;
    link.click();
    showToast('Foto guardada en PNG');
  };

  const sunState = computeSunState(solarHour, northOffset);

  return (
    <div className="fixed inset-0 z-30 overflow-hidden bg-[#0B1220] select-none touch-none">
      {/* Background: real empty Argentine lot OR live rear camera */}
      <img
        ref={backdropImgRef}
        src={LOT_BACKDROP_URL}
        alt="Terreno vacío de referencia"
        crossOrigin="anonymous"
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
          bgMode === 'terrain' ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <video
        ref={videoRef}
        playsInline
        muted
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
          bgMode === 'camera' ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Isolated Three.js transparent AR WebGL canvas */}
      <div
        ref={mountRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing"
      />

      {/* Top minimal AR bar (no backdrop-blur over WebGL!) */}
      <header className="pt-safe pointer-events-none absolute top-0 right-0 left-0 z-20 flex items-center justify-between gap-2 px-3 pb-2">
        <div className="pointer-events-auto flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onBack();
            }}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-[#0B1220]/85 text-white transition hover:bg-[#152238] active:scale-95"
            aria-label="Volver a la biblioteca"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 rounded-2xl border border-white/15 bg-[#0B1220]/82 px-3 py-1.5">
            <div className="truncate text-xs font-bold text-white sm:text-sm">{experience.name}</div>
            <div className="truncate text-[11px] text-slate-300">
              {scaleMode === '1:1' ? 'Escala 1:1 real' : 'Maqueta 1:25'} · {sunState.formattedTime} hs
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          {walkMode && (
            <button
              type="button"
              onClick={toggleGyro}
              className={`flex h-11 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition active:scale-95 ${
                gyroActive
                  ? 'border-sky-300 bg-sky-400 text-slate-950'
                  : 'border-white/20 bg-[#0B1220]/85 text-white hover:bg-[#152238]'
              }`}
              aria-label="Activar giroscopio"
              title="Mirar girando el teléfono"
            >
              <Compass className="h-4 w-4" />
              <span className="hidden sm:inline">Giro</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (bgMode === 'camera') {
                stopCamera();
                setBgMode('terrain');
                setCameraNotice(null);
              } else {
                enableCamera();
              }
            }}
            className={`flex h-11 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition active:scale-95 ${
              bgMode === 'camera'
                ? 'border-emerald-400/60 bg-emerald-500/90 text-slate-950'
                : 'border-white/20 bg-[#0B1220]/85 text-white hover:bg-[#152238]'
            }`}
            aria-label={bgMode === 'camera' ? 'Cambiar a terreno demo' : 'Activar cámara trasera'}
          >
            {bgMode === 'camera' ? <ImageIcon className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
            <span className="hidden sm:inline">{bgMode === 'camera' ? 'Terreno' : 'Cámara'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!isPlaced) return;
              setIsLocked((v) => {
                const next = !v;
                showToast(next ? 'Obra fijada en el terreno' : 'Obra desbloqueada');
                return next;
              });
            }}
            disabled={!isPlaced}
            className={`flex h-11 w-11 items-center justify-center rounded-full border transition active:scale-95 disabled:opacity-45 ${
              isLocked
                ? 'border-amber-400/70 bg-amber-400 text-slate-950'
                : 'border-white/20 bg-[#0B1220]/85 text-white hover:bg-[#152238]'
            }`}
            aria-label={isLocked ? 'Desbloquear obra' : 'Fijar obra'}
            title={isLocked ? 'Desbloquear obra' : 'Fijar obra'}
          >
            {isLocked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-[#0B1220]/85 text-white transition hover:bg-[#152238] active:scale-95"
            aria-label="Reubicar casa"
            title="Reubicar casa"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Center placement prompt positioned cleanly below the green reticle */}
      {!isPlaced && glbProgress === null && !glbError && (
        <div className="pointer-events-none absolute right-4 bottom-32 left-4 z-10 flex justify-center">
          <button
            type="button"
            onClick={() => {
              setIsPlaced(true);
              showToast('Casa ubicada sobre el terreno');
            }}
            className="pointer-events-auto rounded-full border border-emerald-400/60 bg-[#0B1220]/90 px-5 py-2.5 text-sm font-semibold text-white shadow-xl"
          >
            Tocá el terreno para ubicar la casa
          </button>
        </div>
      )}

      {glbProgress !== null && (
        <div className="absolute top-20 right-4 left-4 z-20 mx-auto max-w-xs rounded-2xl border border-white/15 bg-[#0B1220]/92 p-3.5 shadow-xl">
          <div className="flex items-center justify-between text-xs font-semibold text-white">
            <span>Descargando modelo .GLB…</span>
            <span className="font-mono text-emerald-300">{glbProgress}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all"
              style={{ width: `${Math.max(8, glbProgress)}%` }}
            />
          </div>
        </div>
      )}

      {glbError && (
        <div className="absolute top-20 right-4 left-4 z-20 mx-auto max-w-sm rounded-2xl border border-amber-400/40 bg-[#0B1220]/95 p-4 text-xs text-slate-100 shadow-2xl">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <p className="font-semibold text-amber-200">{glbError}</p>
              <p className="mt-1 text-slate-300">
                El servidor remoto debe permitir lectura HTTPS pública o CORS.
              </p>
              <button
                type="button"
                onClick={loadFallbackModel}
                className="mt-3 min-h-9 rounded-lg bg-emerald-500 px-3.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                Abrir modelo 3D demo
              </button>
            </div>
          </div>
        </div>
      )}

      {webglError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#0B1220]/95 p-6 text-center">
          <div className="max-w-xs rounded-2xl border border-white/15 bg-[#121D33] p-5">
            <p className="text-sm font-semibold text-white">{webglError}</p>
            <button
              type="button"
              onClick={onBack}
              className="mt-4 min-h-11 w-full rounded-xl bg-emerald-500 font-bold text-slate-950"
            >
              Volver a la biblioteca
            </button>
          </div>
        </div>
      )}

      {cameraNotice && (
        <div className="pointer-events-none absolute top-20 left-1/2 z-20 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-xl border border-white/15 bg-[#0B1220]/90 px-3.5 py-2 text-center text-xs text-slate-200">
          {cameraNotice}
        </div>
      )}

      {toast && (
        <div className="pointer-events-none absolute top-20 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-emerald-400/45 bg-[#0B1220]/95 px-4 py-2 text-xs font-semibold text-emerald-200 shadow-lg">
          <Check className="h-3.5 w-3.5" />
          {toast}
        </div>
      )}

      {/* Collapsible Bottom AR Dock (Vuforia View–style) */}
      <footer className="pb-safe-dock pointer-events-none absolute right-0 bottom-0 left-0 z-20 flex flex-col items-center px-3">
        {/* Slide-up tool sheets */}
        {activeTool === 'sun' && dockExpanded && (
          <div className="pointer-events-auto mb-2.5 w-full max-w-md rounded-2xl border border-white/15 bg-[#0B1220]/92 p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Sun className="h-4 w-4 text-amber-300" />
                Asoleamiento en vivo
              </div>
              <span className="font-mono text-xs font-semibold text-amber-200">
                {sunState.formattedTime} hs · {sunState.phaseLabel}
              </span>
            </div>
            <label className="block text-[11px] font-medium text-slate-300">
              Hora solar (6:00 a 20:00 hs)
              <input
                type="range"
                min={SOLAR_MIN_HOUR}
                max={SOLAR_MAX_HOUR}
                step={0.1}
                value={solarHour}
                onChange={(e) => setSolarHour(Number(e.target.value))}
                className="arq-slider mt-2 w-full"
              />
            </label>
            <label className="mt-3 block text-[11px] font-medium text-slate-300">
              Orientación del Norte ({Math.round(northOffset)}°)
              <input
                type="range"
                min={0}
                max={360}
                step={5}
                value={northOffset}
                onChange={(e) => setNorthOffset(Number(e.target.value))}
                className="arq-slider mt-2 w-full"
              />
            </label>
          </div>
        )}

        {activeTool === 'layers' && dockExpanded && (
          <div className="pointer-events-auto mb-2.5 w-full max-w-md rounded-2xl border border-white/15 bg-[#0B1220]/92 p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Layers className="h-4 w-4 text-emerald-400" />
                Capas y ajuste de obra
              </div>
              <div className="flex rounded-lg border border-white/15 bg-white/5 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setVariant('A')}
                  className={`rounded-md px-2.5 py-1 font-semibold transition ${
                    variant === 'A' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                  }`}
                >
                  Opción A
                </button>
                <button
                  type="button"
                  onClick={() => setVariant('B')}
                  className={`rounded-md px-2.5 py-1 font-semibold transition ${
                    variant === 'B' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                  }`}
                >
                  Opción B
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setShowRoof((v) => !v)}
                className={`min-h-11 rounded-xl border text-xs font-semibold transition ${
                  showRoof
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
                    : 'border-white/10 bg-white/5 text-slate-400'
                }`}
              >
                Techos
              </button>
              <button
                type="button"
                onClick={() => setShowFurniture((v) => !v)}
                className={`min-h-11 rounded-xl border text-xs font-semibold transition ${
                  showFurniture
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
                    : 'border-white/10 bg-white/5 text-slate-400'
                }`}
              >
                Muebles
              </button>
              <button
                type="button"
                onClick={() => setShowStructure((v) => !v)}
                className={`min-h-11 rounded-xl border text-xs font-semibold transition ${
                  showStructure
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
                    : 'border-white/10 bg-white/5 text-slate-400'
                }`}
              >
                Estructura
              </button>
            </div>

            <label className="mt-3 block text-[11px] font-medium text-slate-300">
              Ajuste de altura sobre terreno ({heightOffset >= 0 ? '+' : ''}
              {heightOffset.toFixed(2)} m)
              <input
                type="range"
                min={-1.5}
                max={2.0}
                step={0.05}
                value={heightOffset}
                onChange={(e) => setHeightOffset(Number(e.target.value))}
                className="arq-slider mt-2 w-full"
              />
            </label>
          </div>
        )}

        {/* Indoor Walk-Through: Room Jump Chips + D-Pad */}
        {walkMode && dockExpanded && activeTool === 'none' && (
          <div className="pointer-events-auto mb-2.5 flex w-full max-w-lg items-end justify-between gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
              {waypoints.map((wp) => (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() => jumpToRoom(wp)}
                  className={`min-h-10 rounded-xl border px-3 text-xs font-bold transition active:scale-95 ${
                    activeRoomId === wp.id
                      ? 'border-emerald-300 bg-emerald-500 text-slate-950'
                      : 'border-white/20 bg-[#0B1220]/88 text-white hover:bg-[#152238]'
                  }`}
                >
                  {wp.label}
                </button>
              ))}
            </div>

            {/* Compact Walk D-Pad */}
            <div className="grid shrink-0 grid-cols-3 gap-1 rounded-2xl border border-white/15 bg-[#0B1220]/85 p-1.5">
              <div />
              <button
                type="button"
                onClick={() => walkStep(0.9, 0)}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white active:bg-emerald-500 active:text-slate-950"
                aria-label="Avanzar"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
              <div />
              <button
                type="button"
                onClick={() => walkStep(0, -0.75)}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white active:bg-emerald-500 active:text-slate-950"
                aria-label="Paso a la izquierda"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => walkStep(-0.9, 0)}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white active:bg-emerald-500 active:text-slate-950"
                aria-label="Retroceder"
              >
                <ArrowDown className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => walkStep(0, 0.75)}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white active:bg-emerald-500 active:text-slate-950"
                aria-label="Paso a la derecha"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Dock collapse handle */}
        <button
          type="button"
          onClick={() => {
            setDockExpanded((v) => !v);
            if (dockExpanded) setActiveTool('none');
          }}
          className="pointer-events-auto mb-1.5 flex h-7 w-14 items-center justify-center rounded-full border border-white/15 bg-[#0B1220]/82 text-slate-200 hover:bg-[#152238]"
          aria-label={dockExpanded ? 'Ocultar controles' : 'Mostrar controles'}
        >
          {dockExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </button>

        {dockExpanded && (
          <div className="pointer-events-auto grid w-full max-w-lg grid-cols-5 gap-1 rounded-2xl border border-white/15 bg-[#0B1220]/90 p-1.5 shadow-2xl">
            <button
              type="button"
              onClick={() => {
                if (walkMode) setWalkMode(false);
                const next = scaleMode === '1:1' ? '1:25' : '1:1';
                setScaleMode(next);
                showToast(next === '1:1' ? 'Escala real 1:1' : 'Modo maqueta 1:25');
              }}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold transition active:scale-95 sm:text-[11px] ${
                scaleMode === '1:25' && !walkMode
                  ? 'bg-emerald-500/20 text-emerald-200'
                  : 'text-slate-100 hover:bg-white/10'
              }`}
            >
              <Maximize2 className="h-4 w-4" />
              <span>{scaleMode}</span>
            </button>

            <button
              type="button"
              onClick={toggleWalkMode}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-bold transition active:scale-95 sm:text-[11px] ${
                walkMode
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-emerald-200 hover:bg-emerald-500/15'
              }`}
            >
              {walkMode ? <DoorOpen className="h-4 w-4" /> : <Footprints className="h-4 w-4" />}
              <span>{walkMode ? 'Salir' : 'Entrar'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTool((t) => (t === 'sun' ? 'none' : 'sun'))}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold transition active:scale-95 sm:text-[11px] ${
                activeTool === 'sun'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-100 hover:bg-white/10'
              }`}
            >
              <Sun className="h-4 w-4" />
              <span>Sol</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTool((t) => (t === 'layers' ? 'none' : 'layers'))}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold transition active:scale-95 sm:text-[11px] ${
                activeTool === 'layers'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-100 hover:bg-white/10'
              }`}
            >
              <Layers className="h-4 w-4" />
              <span>Capas</span>
            </button>

            <button
              type="button"
              onClick={handleSnapshot}
              className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl bg-white text-[10px] font-bold text-slate-950 transition hover:bg-slate-200 active:scale-95 sm:text-[11px]"
            >
              <Camera className="h-4 w-4" />
              <span>Foto</span>
            </button>
          </div>
        )}
      </footer>
    </div>
  );
}

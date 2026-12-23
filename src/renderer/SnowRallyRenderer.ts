import * as THREE from 'three';
import {
  getTrackProximity,
  ROAD_HALF_WIDTH,
  ROAD_SHOULDER_WIDTH,
  sampleTerrainHeight,
  TERRAIN_ELEMENT_SIZE,
  TERRAIN_HALF_SIZE,
  TERRAIN_SEGMENTS,
  TRACK_LOOP_SAMPLES,
} from '../engine/terrain';
import type {
  CameraMode,
  CourseData,
  VehicleTelemetry,
} from '../types/game';

interface GateVisual {
  readonly group: THREE.Group;
  readonly archMat: THREE.MeshStandardMaterial;
  readonly stripMat: THREE.MeshStandardMaterial;
  readonly beacon: THREE.Mesh;
  readonly beaconMat: THREE.MeshBasicMaterial;
  readonly baseY: number;
}

interface SprayParticle {
  alive: boolean;
  age: number;
  maxAge: number;
  vx: number;
  vy: number;
  vz: number;
}

const SNOWFLAKE_COUNT = 900;
const SPRAY_COUNT = 220;
const TRACK_MARK_COUNT = 320;

export class SnowRallyRenderer {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly resizeObserver: ResizeObserver;

  private readonly carGroup: THREE.Group;
  private readonly wheelGroups: THREE.Group[] = [];
  private readonly brakeLightMat: THREE.MeshStandardMaterial;
  private readonly gates: GateVisual[] = [];

  private readonly snowPoints: THREE.Points;
  private readonly snowPositions: Float32Array;
  private readonly snowSpeeds: Float32Array;

  private readonly sprayPoints: THREE.Points;
  private readonly sprayPositions: Float32Array;
  private readonly sprayData: SprayParticle[] = [];
  private sprayCursor = 0;

  private readonly trackMarksMesh: THREE.InstancedMesh;
  private trackMarkCursor = 0;
  private readonly lastWheelTrackPos: (THREE.Vector3 | null)[] = [null, null, null, null];

  private readonly camCurrentPos = new THREE.Vector3();
  private readonly camCurrentLook = new THREE.Vector3();
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpVecC = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpScale = new THREE.Vector3();

  private cameraInitialized = false;
  private disposed = false;

  constructor(
    container: HTMLElement,
    course: CourseData,
    heightfieldMatrix: number[][],
  ) {
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#DCE8F7');
    this.scene.fog = new THREE.FogExp2('#DCE8F7', 0.0038);

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.2, 650);
    this.renderer.setSize(width, height, false);

    // Lighting
    const hemi = new THREE.HemisphereLight('#DDF0FF', '#B8C9DF', 1.15);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight('#FFF6E8', 2.05);
    this.sunLight.position.set(55, 82, 42);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 220;
    const shadowExtent = 58;
    this.sunLight.shadow.camera.left = -shadowExtent;
    this.sunLight.shadow.camera.right = shadowExtent;
    this.sunLight.shadow.camera.top = shadowExtent;
    this.sunLight.shadow.camera.bottom = -shadowExtent;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Sky dome gradient
    this.scene.add(this.buildSkyDome());

    // Exact terrain mesh built from heightfield matrix (1:1 match with cannon-es)
    this.scene.add(this.buildTerrainMesh(heightfieldMatrix));

    // Distant monumental mountain peaks framing the alpine bowl
    this.scene.add(this.buildDistantMountains());

    // Trackside rally marker stakes
    this.scene.add(this.buildTrackStakes());

    // Trees and boulders matching physics colliders
    this.scene.add(this.buildScenery(course));

    // 8 golden checkpoint gates
    for (const gate of course.checkpoints) {
      const visual = this.buildCheckpointGate(gate.position, gate.forward);
      this.gates.push(visual);
      this.scene.add(visual.group);
    }

    // Rally car & independent suspension wheels
    const { carGroup, brakeLightMat } = this.buildRallyCar();
    this.carGroup = carGroup;
    this.brakeLightMat = brakeLightMat;
    this.scene.add(this.carGroup);

    for (let i = 0; i < 4; i++) {
      const wheel = this.buildWheel(i < 2);
      this.wheelGroups.push(wheel);
      this.scene.add(wheel);
    }

    // Tire track marks ring buffer
    const trackGeo = new THREE.PlaneGeometry(0.46, 0.92);
    trackGeo.rotateX(-Math.PI / 2);
    const trackMat = new THREE.MeshBasicMaterial({
      color: '#93A7C2',
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.trackMarksMesh = new THREE.InstancedMesh(trackGeo, trackMat, TRACK_MARK_COUNT);
    this.trackMarksMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.tmpMatrix.makeScale(0, 0, 0);
    for (let i = 0; i < TRACK_MARK_COUNT; i++) {
      this.trackMarksMesh.setMatrixAt(i, this.tmpMatrix);
    }
    this.trackMarksMesh.frustumCulled = false;
    this.scene.add(this.trackMarksMesh);

    // Snow spray particles behind tires
    this.sprayPositions = new Float32Array(SPRAY_COUNT * 3);
    for (let i = 0; i < SPRAY_COUNT; i++) {
      this.sprayPositions[i * 3 + 1] = -999;
      this.sprayData.push({ alive: false, age: 0, maxAge: 0.5, vx: 0, vy: 0, vz: 0 });
    }
    const sprayGeo = new THREE.BufferGeometry();
    sprayGeo.setAttribute('position', new THREE.BufferAttribute(this.sprayPositions, 3));
    const sprayMat = new THREE.PointsMaterial({
      color: '#FFFFFF',
      size: 0.62,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.sprayPoints = new THREE.Points(sprayGeo, sprayMat);
    this.sprayPoints.frustumCulled = false;
    this.scene.add(this.sprayPoints);

    // Ambient falling snowflakes
    this.snowPositions = new Float32Array(SNOWFLAKE_COUNT * 3);
    this.snowSpeeds = new Float32Array(SNOWFLAKE_COUNT);
    for (let i = 0; i < SNOWFLAKE_COUNT; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.snowPositions[i * 3 + 1] = Math.random() * 44;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
      this.snowSpeeds[i] = 2.6 + Math.random() * 2.4;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      color: '#FFFFFF',
      size: 0.28,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.snowPoints.frustumCulled = false;
    this.scene.add(this.snowPoints);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
  }

  private buildSkyDome(): THREE.Mesh {
    const geo = new THREE.SphereGeometry(520, 28, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#2E6FD8') },
        midColor: { value: new THREE.Color('#8AB7F0') },
        bottomColor: { value: new THREE.Color('#E8F0FA') },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
          vec3 col = mix(bottomColor, midColor, smoothstep(0.0, 0.28, h));
          col = mix(col, topColor, smoothstep(0.24, 0.88, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    return new THREE.Mesh(geo, mat);
  }

  private buildTerrainMesh(heightfieldMatrix: number[][]): THREE.Mesh {
    const cols = TERRAIN_SEGMENTS + 1;
    const vertCount = cols * cols;
    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const indices: number[] = [];

    for (let i = 0; i <= TERRAIN_SEGMENTS; i++) {
      const worldX = -TERRAIN_HALF_SIZE + i * TERRAIN_ELEMENT_SIZE;
      for (let j = 0; j <= TERRAIN_SEGMENTS; j++) {
        const worldZ = TERRAIN_HALF_SIZE - j * TERRAIN_ELEMENT_SIZE;
        const worldY = heightfieldMatrix[i][j];
        const v = i * cols + j;
        positions[v * 3] = worldX;
        positions[v * 3 + 1] = worldY;
        positions[v * 3 + 2] = worldZ;
      }
    }

    // Triangle winding matches cannon-es Heightfield exact diagonal split (fx + fy = elementSize)
    for (let i = 0; i < TERRAIN_SEGMENTS; i++) {
      for (let j = 0; j < TERRAIN_SEGMENTS; j++) {
        const a = i * cols + j;
        const b = (i + 1) * cols + j;
        const c = i * cols + (j + 1);
        const d = (i + 1) * cols + (j + 1);
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    const normals = geometry.attributes.normal.array as Float32Array;
    const color = new THREE.Color();
    const powderColor = new THREE.Color('#F7FAFE');
    const roadColor = new THREE.Color('#D5E3F5');
    const rutColor = new THREE.Color('#BECEE4');
    const bankColor = new THREE.Color('#E8EFF9');
    const rockColor = new THREE.Color('#5A687D');
    const rimRockColor = new THREE.Color('#708098');

    for (let v = 0; v < vertCount; v++) {
      const x = positions[v * 3];
      const z = positions[v * 3 + 2];
      const ny = normals[v * 3 + 1];
      const prox = getTrackProximity(x, z);
      const d = prox.distance;

      if (d <= ROAD_HALF_WIDTH) {
        // Subtle twin wheel rut darkening inside the groomed rally corridor
        const rutDist = Math.abs(Math.abs(d) - 2.3);
        const rutBlend = Math.exp(-(rutDist * rutDist) / 1.8) * 0.48;
        color.copy(roadColor).lerp(rutColor, rutBlend);
      } else if (d <= ROAD_SHOULDER_WIDTH) {
        const t = (d - ROAD_HALF_WIDTH) / (ROAD_SHOULDER_WIDTH - ROAD_HALF_WIDTH);
        color.copy(bankColor).lerp(powderColor, t);
      } else {
        color.copy(powderColor);
      }

      // Exposed alpine slate rock on steep slopes & bowl rim
      if (ny < 0.78) {
        const rockBlend = Math.min(1, (0.78 - ny) / 0.24);
        const r = Math.hypot(x, z);
        color.lerp(r > 115 ? rimRockColor : rockColor, rockBlend * 0.85);
      }

      colors[v * 3] = color.r;
      colors[v * 3 + 1] = color.g;
      colors[v * 3 + 2] = color.b;
    }

    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.02,
      flatShading: false,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  private buildDistantMountains(): THREE.Group {
    const group = new THREE.Group();
    const peakCount = 26;
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#6E7F97',
      roughness: 0.92,
      metalness: 0.04,
      flatShading: true,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: '#F3F7FD',
      roughness: 0.88,
      metalness: 0.0,
      flatShading: true,
    });

    for (let i = 0; i < peakCount; i++) {
      const angle = (i / peakCount) * Math.PI * 2;
      const jitter = Math.sin(i * 4.1) * 18;
      const radius = 215 + (i % 3) * 42 + jitter;
      const height = 74 + Math.abs(Math.sin(i * 2.7)) * 78;
      const baseR = 46 + (i % 4) * 14;

      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      const body = new THREE.Mesh(new THREE.ConeGeometry(baseR, height, 6), rockMat);
      body.position.set(x, height * 0.42 - 8, z);
      body.rotation.y = i * 1.1;
      group.add(body);

      const cap = new THREE.Mesh(
        new THREE.ConeGeometry(baseR * 0.46, height * 0.46, 6),
        capMat,
      );
      cap.position.set(x, height * 0.69 - 8, z);
      cap.rotation.y = i * 1.1;
      group.add(cap);
    }

    return group;
  }

  private buildTrackStakes(): THREE.Group {
    const group = new THREE.Group();
    const stakeGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.55, 6);
    const tipGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.34, 6);
    const stakeWhiteMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.5 });
    const stakeCobaltMat = new THREE.MeshStandardMaterial({ color: '#2563EB', roughness: 0.4 });
    const stakeOrangeMat = new THREE.MeshStandardMaterial({ color: '#EA580C', roughness: 0.4 });

    const count = TRACK_LOOP_SAMPLES.length;
    for (let i = 0; i < count; i += 2) {
      const s = TRACK_LOOP_SAMPLES[i];
      // Perpendicular left vector to (tx, tz) is (-tz, tx)
      const nx = -s.tz;
      const nz = s.tx;
      const isOuterHint = i % 8 === 0;

      for (const side of [-1, 1]) {
        const px = s.x + nx * side * (ROAD_HALF_WIDTH + 1.35);
        const pz = s.z + nz * side * (ROAD_HALF_WIDTH + 1.35);
        const py = sampleTerrainHeight(px, pz);

        const pole = new THREE.Mesh(stakeGeo, stakeWhiteMat);
        pole.position.set(px, py + 0.65, pz);
        pole.castShadow = true;
        group.add(pole);

        const tip = new THREE.Mesh(
          tipGeo,
          side === 1 ? stakeCobaltMat : isOuterHint ? stakeOrangeMat : stakeCobaltMat,
        );
        tip.position.set(px, py + 1.28, pz);
        group.add(tip);
      }
    }

    return group;
  }

  private buildScenery(course: CourseData): THREE.Group {
    const group = new THREE.Group();

    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5A3D2B', roughness: 0.92 });
    const pineMat = new THREE.MeshStandardMaterial({
      color: '#1E4335',
      roughness: 0.88,
      flatShading: true,
    });
    const pineSnowMat = new THREE.MeshStandardMaterial({
      color: '#EFF5FC',
      roughness: 0.9,
      flatShading: true,
    });
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#64748B',
      roughness: 0.9,
      flatShading: true,
    });

    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 2.2, 6);
    const tier1Geo = new THREE.ConeGeometry(2.35, 3.6, 7);
    const tier2Geo = new THREE.ConeGeometry(1.75, 3.2, 7);
    const tier3Geo = new THREE.ConeGeometry(1.15, 2.4, 7);
    const capGeo = new THREE.ConeGeometry(0.75, 1.35, 7);
    const rockGeo = new THREE.DodecahedronGeometry(1.15, 0);

    for (const prop of course.scenery) {
      if (prop.kind === 'pine') {
        const tree = new THREE.Group();
        tree.position.set(prop.x, prop.y, prop.z);
        tree.scale.setScalar(prop.scale);
        tree.rotation.y = prop.rotationY;

        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.y = 1.0;
        trunk.castShadow = true;
        tree.add(trunk);

        const t1 = new THREE.Mesh(tier1Geo, pineMat);
        t1.position.y = 3.2;
        t1.castShadow = true;
        t1.receiveShadow = true;
        tree.add(t1);

        const t2 = new THREE.Mesh(tier2Geo, pineMat);
        t2.position.y = 5.1;
        t2.castShadow = true;
        tree.add(t2);

        const t3 = new THREE.Mesh(tier3Geo, pineMat);
        t3.position.y = 6.6;
        t3.castShadow = true;
        tree.add(t3);

        const snowCap = new THREE.Mesh(capGeo, pineSnowMat);
        snowCap.position.y = 7.35;
        tree.add(snowCap);

        group.add(tree);
      } else {
        const rock = new THREE.Mesh(rockGeo, rockMat);
        rock.position.set(prop.x, prop.y + prop.colliderRadius * 0.36, prop.z);
        rock.scale.set(prop.scale * 1.15, prop.scale * 0.78, prop.scale);
        rock.rotation.set(prop.rotationY * 0.3, prop.rotationY, 0.2);
        rock.castShadow = true;
        rock.receiveShadow = true;
        group.add(rock);
      }
    }

    return group;
  }

  private buildCheckpointGate(
    position: { readonly x: number; readonly y: number; readonly z: number },
    forward: { readonly x: number; readonly z: number },
  ): GateVisual {
    const group = new THREE.Group();
    group.position.set(position.x, position.y, position.z);
    group.rotation.y = Math.atan2(forward.x, forward.z);

    const pylonMat = new THREE.MeshStandardMaterial({
      color: '#111215',
      roughness: 0.45,
      metalness: 0.3,
    });
    const archMat = new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      emissive: '#B45309',
      emissiveIntensity: 0.35,
      roughness: 0.28,
      metalness: 0.55,
    });
    const stripMat = new THREE.MeshStandardMaterial({
      color: '#FBBF24',
      emissive: '#F59E0B',
      emissiveIntensity: 0.7,
      roughness: 0.2,
    });

    const halfWidth = 6.2;
    const pylonGeo = new THREE.BoxGeometry(0.55, 6.2, 0.55);
    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(pylonGeo, pylonMat);
      pylon.position.set(side * halfWidth, 3.0, 0);
      pylon.castShadow = true;
      group.add(pylon);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 5.2, 0.62), stripMat);
      strip.position.set(side * halfWidth, 3.1, 0);
      group.add(strip);
    }

    // Golden arch torus over the rally road
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(halfWidth, 0.34, 12, 32, Math.PI),
      archMat,
    );
    arch.position.set(0, 5.0, 0);
    arch.castShadow = true;
    group.add(arch);

    // Overhead chevron beacon visible behind hill crests
    const beaconMat = new THREE.MeshBasicMaterial({
      color: '#F59E0B',
      transparent: true,
      opacity: 0.9,
    });
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), beaconMat);
    beacon.position.set(0, 15.5, 0);
    beacon.scale.set(0.85, 1.5, 0.85);
    group.add(beacon);

    return {
      group,
      archMat,
      stripMat,
      beacon,
      beaconMat,
      baseY: position.y,
    };
  }

  private buildRallyCar(): {
    readonly carGroup: THREE.Group;
    readonly brakeLightMat: THREE.MeshStandardMaterial;
  } {
    const carGroup = new THREE.Group();

    const bodyWhiteMat = new THREE.MeshStandardMaterial({
      color: '#F7F7F5',
      roughness: 0.32,
      metalness: 0.25,
    });
    const cobaltMat = new THREE.MeshStandardMaterial({
      color: '#2563EB',
      roughness: 0.35,
      metalness: 0.28,
    });
    const carbonMat = new THREE.MeshStandardMaterial({
      color: '#111215',
      roughness: 0.5,
      metalness: 0.2,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#0F172A',
      roughness: 0.12,
      metalness: 0.72,
    });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: '#FFFBE6',
      emissive: '#FEF3C7',
      emissiveIntensity: 1.5,
    });
    const brakeLightMat = new THREE.MeshStandardMaterial({
      color: '#7F1D1D',
      emissive: '#DC2626',
      emissiveIntensity: 0.45,
    });

    // Main sculpted lower body (+Z = front, -Z = rear)
    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.58, 4.18), bodyWhiteMat);
    lowerBody.position.set(0, 0.25, 0);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    carGroup.add(lowerBody);

    // Cobalt rally livery stripe down the center & side skirts
    const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 4.2), cobaltMat);
    hoodStripe.position.set(0, 0.545, 0);
    carGroup.add(hoodStripe);

    const sideSkirtGeo = new THREE.BoxGeometry(2.0, 0.16, 2.55);
    const sideSkirts = new THREE.Mesh(sideSkirtGeo, cobaltMat);
    sideSkirts.position.set(0, 0.05, 0);
    carGroup.add(sideSkirts);

    // Front splitter & rear diffuser
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.12, 0.36), carbonMat);
    splitter.position.set(0, -0.02, 2.02);
    carGroup.add(splitter);

    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.16, 0.32), carbonMat);
    diffuser.position.set(0, 0.0, -2.02);
    carGroup.add(diffuser);

    // Flared rally fenders
    const archGeo = new THREE.BoxGeometry(0.16, 0.36, 0.98);
    for (const sx of [-1, 1]) {
      for (const sz of [1.32, -1.32]) {
        const arch = new THREE.Mesh(archGeo, bodyWhiteMat);
        arch.position.set(sx * 0.98, 0.2, sz);
        arch.castShadow = true;
        carGroup.add(arch);
      }
    }

    // Cabin greenhouse
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.5, 1.98), glassMat);
    cabin.position.set(0, 0.76, -0.15);
    cabin.castShadow = true;
    carGroup.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 1.72), bodyWhiteMat);
    roof.position.set(0, 1.02, -0.15);
    roof.castShadow = true;
    carGroup.add(roof);

    // Roof WRC air scoop
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.44), cobaltMat);
    scoop.position.set(0, 1.1, 0.32);
    carGroup.add(scoop);

    // Rear rally wing
    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.09, 0.42), cobaltMat);
    wingBlade.position.set(0, 1.06, -1.86);
    wingBlade.rotation.x = 0.16;
    wingBlade.castShadow = true;
    carGroup.add(wingBlade);

    for (const sx of [-0.62, 0.62]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.24), carbonMat);
      strut.position.set(sx, 0.79, -1.84);
      carGroup.add(strut);
    }

    // Front rally headlights & quad fog light pod on hood (+Z)
    for (const sx of [-0.68, 0.68]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.08), headlightMat);
      hl.position.set(sx, 0.33, 2.09);
      carGroup.add(hl);
    }
    const podBar = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.18, 0.18), carbonMat);
    podBar.position.set(0, 0.58, 1.74);
    carGroup.add(podBar);
    for (const px of [-0.34, -0.11, 0.11, 0.34]) {
      const lamp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.1, 10),
        headlightMat,
      );
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(px, 0.58, 1.84);
      carGroup.add(lamp);
    }

    // Rear tail / brake light bar (-Z)
    for (const sx of [-0.66, 0.66]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.08), brakeLightMat);
      tl.position.set(sx, 0.36, -2.09);
      carGroup.add(tl);
    }

    return { carGroup, brakeLightMat };
  }

  private buildWheel(isFront: boolean): THREE.Group {
    const group = new THREE.Group();

    const tireMat = new THREE.MeshStandardMaterial({
      color: '#181A20',
      roughness: 0.9,
      metalness: 0.05,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#E5E7EB',
      roughness: 0.32,
      metalness: 0.72,
    });
    const hubMat = new THREE.MeshStandardMaterial({
      color: isFront ? '#2563EB' : '#111215',
      roughness: 0.35,
      metalness: 0.4,
    });

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.34, 20), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    group.add(tire);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.36, 12), rimMat);
    rim.rotation.z = Math.PI / 2;
    group.add(rim);

    // Cross spokes so wheel rotation reads clearly
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.08), hubMat);
    group.add(spoke);
    const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.42), hubMat);
    group.add(spoke2);

    return group;
  }

  private spawnSprayParticle(x: number, y: number, z: number, intensity: number): void {
    const idx = this.sprayCursor;
    this.sprayCursor = (this.sprayCursor + 1) % SPRAY_COUNT;

    this.sprayPositions[idx * 3] = x + (Math.random() - 0.5) * 0.45;
    this.sprayPositions[idx * 3 + 1] = y + 0.15;
    this.sprayPositions[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.45;

    const p = this.sprayData[idx];
    p.alive = true;
    p.age = 0;
    p.maxAge = 0.36 + Math.random() * 0.32;
    p.vx = (Math.random() - 0.5) * (2.6 + intensity * 2.5);
    p.vy = 1.4 + Math.random() * (2.2 + intensity * 2.2);
    p.vz = (Math.random() - 0.5) * (2.6 + intensity * 2.5);
  }

  private addTrackMark(wheelPos: THREE.Vector3, forward: THREE.Vector3): void {
    const groundY = sampleTerrainHeight(wheelPos.x, wheelPos.z) + 0.045;
    const yaw = Math.atan2(forward.x, forward.z);
    this.tmpEuler.set(0, yaw, 0);
    this.tmpQuat.setFromEuler(this.tmpEuler);
    this.tmpScale.set(1, 1, 1);
    this.tmpVecC.set(wheelPos.x, groundY, wheelPos.z);
    this.tmpMatrix.compose(this.tmpVecC, this.tmpQuat, this.tmpScale);
    this.trackMarksMesh.setMatrixAt(this.trackMarkCursor, this.tmpMatrix);
    this.trackMarkCursor = (this.trackMarkCursor + 1) % TRACK_MARK_COUNT;
    this.trackMarksMesh.instanceMatrix.needsUpdate = true;
  }

  public resetEffects(): void {
    this.cameraInitialized = false;
    this.lastWheelTrackPos.fill(null);
    this.tmpMatrix.makeScale(0, 0, 0);
    for (let i = 0; i < TRACK_MARK_COUNT; i++) {
      this.trackMarksMesh.setMatrixAt(i, this.tmpMatrix);
    }
    this.trackMarksMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < SPRAY_COUNT; i++) {
      this.sprayData[i].alive = false;
      this.sprayPositions[i * 3 + 1] = -999;
    }
    this.sprayPoints.geometry.attributes.position.needsUpdate = true;
  }

  public render(
    dtSec: number,
    elapsedSec: number,
    telemetry: VehicleTelemetry,
    cameraMode: CameraMode,
    activeGateIndex: number,
    clearedGates: number,
    isFreeRoam: boolean,
  ): void {
    if (this.disposed) return;

    // Sync chassis transform
    this.carGroup.position.set(
      telemetry.position.x,
      telemetry.position.y,
      telemetry.position.z,
    );
    this.carGroup.quaternion.set(
      telemetry.quaternion.x,
      telemetry.quaternion.y,
      telemetry.quaternion.z,
      telemetry.quaternion.w,
    );
    this.brakeLightMat.emissiveIntensity = telemetry.isBraking ? 2.6 : 0.45;

    // Sync 4 independent suspension wheels + tire tracks + snow spray
    const fwdVec = this.tmpVecB.set(
      telemetry.forward.x,
      telemetry.forward.y,
      telemetry.forward.z,
    );

    for (let i = 0; i < 4; i++) {
      const w = telemetry.wheels[i];
      const wg = this.wheelGroups[i];
      wg.position.set(w.position.x, w.position.y, w.position.z);
      wg.quaternion.set(w.quaternion.x, w.quaternion.y, w.quaternion.z, w.quaternion.w);

      if (w.groundContact && telemetry.speedKmh > 6) {
        const currentPos = this.tmpVecA.set(w.position.x, w.position.y, w.position.z);
        const last = this.lastWheelTrackPos[i];
        if (!last || currentPos.distanceToSquared(last) > 0.62) {
          this.addTrackMark(currentPos, fwdVec);
          if (!last) {
            this.lastWheelTrackPos[i] = currentPos.clone();
          } else {
            last.copy(currentPos);
          }
        }

        const rearWheel = !w.isFront;
        if ((telemetry.isDrifting || (rearWheel && telemetry.speedKmh > 38)) && Math.random() < (telemetry.isDrifting ? 0.92 : 0.42)) {
          this.spawnSprayParticle(
            w.position.x,
            w.position.y - 0.3,
            w.position.z,
            telemetry.isDrifting ? 1.2 : 0.5,
          );
        }
      } else {
        this.lastWheelTrackPos[i] = null;
      }
    }

    // Update snow spray physics
    for (let i = 0; i < SPRAY_COUNT; i++) {
      const p = this.sprayData[i];
      if (!p.alive) continue;
      p.age += dtSec;
      if (p.age >= p.maxAge) {
        p.alive = false;
        this.sprayPositions[i * 3 + 1] = -999;
        continue;
      }
      p.vy -= 5.8 * dtSec;
      this.sprayPositions[i * 3] += p.vx * dtSec;
      this.sprayPositions[i * 3 + 1] += p.vy * dtSec;
      this.sprayPositions[i * 3 + 2] += p.vz * dtSec;
    }
    this.sprayPoints.geometry.attributes.position.needsUpdate = true;

    // Update checkpoint gate visuals (pulse active golden gate & overhead chevron beacon)
    for (let i = 0; i < this.gates.length; i++) {
      const gate = this.gates[i];
      if (isFreeRoam) {
        gate.archMat.color.set('#F59E0B');
        gate.archMat.emissive.set('#B45309');
        gate.archMat.emissiveIntensity = 0.28;
        gate.stripMat.emissiveIntensity = 0.45;
        gate.beacon.visible = false;
      } else if (i < clearedGates) {
        gate.archMat.color.set('#2563EB');
        gate.archMat.emissive.set('#1D4ED8');
        gate.archMat.emissiveIntensity = 0.45;
        gate.stripMat.color.set('#60A5FA');
        gate.stripMat.emissive.set('#2563EB');
        gate.stripMat.emissiveIntensity = 0.55;
        gate.beacon.visible = false;
      } else if (i === activeGateIndex) {
        const pulse = 0.8 + 0.5 * Math.sin(elapsedSec * 5.2);
        gate.archMat.color.set('#FBBF24');
        gate.archMat.emissive.set('#F59E0B');
        gate.archMat.emissiveIntensity = pulse;
        gate.stripMat.color.set('#FEF08A');
        gate.stripMat.emissive.set('#F59E0B');
        gate.stripMat.emissiveIntensity = pulse * 1.1;
        gate.beacon.visible = true;
        gate.beacon.position.y = 14.5 + Math.sin(elapsedSec * 3.8) * 1.6;
        gate.beacon.rotation.y = elapsedSec * 2.2;
        gate.beaconMat.color.set('#F59E0B');
      } else {
        gate.archMat.color.set('#B48632');
        gate.archMat.emissive.set('#785210');
        gate.archMat.emissiveIntensity = 0.14;
        gate.stripMat.color.set('#D97706');
        gate.stripMat.emissive.set('#B45309');
        gate.stripMat.emissiveIntensity = 0.2;
        gate.beacon.visible = false;
      }
    }

    // Update shadow-casting sun to track car smoothly
    this.sunLight.position.set(
      telemetry.position.x + 52,
      telemetry.position.y + 78,
      telemetry.position.z + 38,
    );
    this.sunLight.target.position.set(
      telemetry.position.x,
      telemetry.position.y,
      telemetry.position.z,
    );
    this.sunLight.target.updateMatrixWorld();

    // Update camera
    this.updateCamera(dtSec, telemetry, cameraMode);

    // Update ambient falling snow centered around camera
    const cx = this.camera.position.x;
    const cy = this.camera.position.y;
    const cz = this.camera.position.z;
    for (let i = 0; i < SNOWFLAKE_COUNT; i++) {
      let sx = this.snowPositions[i * 3] - dtSec * 1.4;
      let sy = this.snowPositions[i * 3 + 1] - dtSec * this.snowSpeeds[i];
      let sz = this.snowPositions[i * 3 + 2] + dtSec * 0.6;

      if (sy < cy - 14) sy = cy + 26;
      if (sx < cx - 45) sx += 90;
      else if (sx > cx + 45) sx -= 90;
      if (sz < cz - 45) sz += 90;
      else if (sz > cz + 45) sz -= 90;

      this.snowPositions[i * 3] = sx;
      this.snowPositions[i * 3 + 1] = sy;
      this.snowPositions[i * 3 + 2] = sz;
    }
    this.snowPoints.geometry.attributes.position.needsUpdate = true;

    this.renderer.render(this.scene, this.camera);
  }

  private updateCamera(
    dtSec: number,
    telemetry: VehicleTelemetry,
    cameraMode: CameraMode,
  ): void {
    const carPos = this.tmpVecA.set(
      telemetry.position.x,
      telemetry.position.y,
      telemetry.position.z,
    );
    const carFwd = this.tmpVecB.set(
      telemetry.forward.x,
      telemetry.forward.y,
      telemetry.forward.z,
    ).normalize();

    if (cameraMode === 'hood') {
      const targetPos = carPos
        .clone()
        .addScaledVector(carFwd, 1.05)
        .add(new THREE.Vector3(0, 1.28, 0));
      const targetLook = carPos
        .clone()
        .addScaledVector(carFwd, 18.0)
        .add(new THREE.Vector3(0, 1.15, 0));

      this.camera.position.copy(targetPos);
      this.camera.lookAt(targetLook);
      this.camCurrentPos.copy(targetPos);
      this.camCurrentLook.copy(targetLook);
      this.camera.fov += (64 - this.camera.fov) * Math.min(1, dtSec * 8);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Chase camera blends car forward and horizontal velocity so drifts frame dynamically
    const velHoriz = new THREE.Vector3(telemetry.velocity.x, 0, telemetry.velocity.z);
    const dir = new THREE.Vector3(carFwd.x, 0, carFwd.z).normalize();
    if (velHoriz.lengthSq() > 25 && telemetry.forwardSpeedMs > 2) {
      velHoriz.normalize();
      dir.lerp(velHoriz, 0.36).normalize();
    }

    const desiredPos = new THREE.Vector3(
      carPos.x - dir.x * 7.6,
      Math.max(carPos.y + 3.15, sampleTerrainHeight(carPos.x - dir.x * 7.6, carPos.z - dir.z * 7.6) + 1.5),
      carPos.z - dir.z * 7.6,
    );
    const desiredLook = new THREE.Vector3(
      carPos.x + carFwd.x * 5.2,
      carPos.y + 1.05,
      carPos.z + carFwd.z * 5.2,
    );

    if (!this.cameraInitialized) {
      this.camCurrentPos.copy(desiredPos);
      this.camCurrentLook.copy(desiredLook);
      this.cameraInitialized = true;
    } else {
      const alphaPos = 1 - Math.exp(-dtSec * 7.2);
      const alphaLook = 1 - Math.exp(-dtSec * 12.5);
      this.camCurrentPos.lerp(desiredPos, alphaPos);
      this.camCurrentLook.lerp(desiredLook, alphaLook);
    }

    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camCurrentLook);

    const targetFov = 58 + Math.min(10, telemetry.speedKmh * 0.075);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dtSec * 4.5);
      this.camera.updateProjectionMatrix();
    }
  }

  public handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  public dispose(): void {
    this.disposed = true;
    this.resizeObserver.disconnect();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

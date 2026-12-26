import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { drawPlayerFaceTexture } from '../game/faceRenderer';
import type {
  DRSReviewData,
  DeliverySpec,
  MatchFormat,
  PlayerFaceConfig,
  ShotType,
  Team,
  TimeOfDay,
} from '../game/types';

export type CameraPreset = 'BROADCAST' | 'BATTING' | 'BOWLING' | 'DYNAMIC' | 'DRS' | 'CELEBRATION';

export interface SceneInitOptions {
  homeTeam: Team;
  awayTeam: Team;
  battingTeam: Team;
  bowlingTeam: Team;
  format: MatchFormat;
  timeOfDay: TimeOfDay;
  strikerFace: PlayerFaceConfig;
  bowlerFace: PlayerFaceConfig;
  isNets?: boolean;
  onDeliveryPhase?: (phase: 'runup' | 'released' | 'bounced' | 'at_crease' | 'done') => void;
  onBallImpact?: (kind: 'bounce' | 'bat' | 'stumps' | 'boundary') => void;
}

interface PlayerRig {
  group: THREE.Group;
  torso: THREE.Group;
  head: THREE.Mesh;
  headMat: THREE.MeshStandardMaterial;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  bat?: THREE.Group;
  jerseyMat: THREE.MeshStandardMaterial;
  helmetGroup?: THREE.Group;
  capGroup?: THREE.Group;
  basePos: THREE.Vector3;
  baseRotY: number;
}

interface StumpRig {
  stumps: THREE.Mesh[];
  bails: THREE.Mesh[];
  homePos: THREE.Vector3;
  velocities: THREE.Vector3[];
  angVel: THREE.Vector3[];
  scattered: boolean;
}

interface ParticleBurst {
  points: THREE.Points;
  velocities: Float32Array;
  life: number;
  maxLife: number;
}

// Pre-allocated scratch math helpers (zero GC in render loop)
const _vec3 = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _camLook = new THREE.Vector3(0, 1.2, 8);
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export function detectSoftwareGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class StadiumScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock: THREE.Clock;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;

  private options: SceneInitOptions;
  private cameraPreset: CameraPreset = 'BROADCAST';
  private customCameraGoal: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;

  private ballMesh!: THREE.Mesh;
  private ballShadow!: THREE.Mesh;
  private ballTrailMesh!: THREE.Line;
  private ballTrailPoints: THREE.Vector3[] = [];
  private ballVel = new THREE.Vector3();
  private ballPos = new THREE.Vector3(0, 1.9, -10.5);

  private strikerRig!: PlayerRig;
  private nonStrikerRig!: PlayerRig;
  private bowlerRig!: PlayerRig;
  private keeperRig!: PlayerRig;
  private umpireRig!: PlayerRig;
  private fielders: PlayerRig[] = [];

  private northStumps!: StumpRig;
  private southStumps!: StumpRig;

  private crowdMesh!: THREE.InstancedMesh;
  private crowdCount = 720;
  private crowdBaseMatrices: THREE.Matrix4[] = [];
  private crowdJumpEnergy = 0;

  private scoreboardCanvas!: HTMLCanvasElement;
  private scoreboardTex!: THREE.CanvasTexture;
  private ledBannerMat!: THREE.MeshStandardMaterial;

  private drsGroup = new THREE.Group();
  private bowlingMarker!: THREE.Group;
  private particles: ParticleBurst[] = [];

  // Delivery / Shot animation state
  private animMode: 'idle' | 'runup' | 'flight_to_bat' | 'shot_flight' | 'celebration' | 'drs' = 'idle';
  private animTime = 0;
  private currentDelivery: DeliverySpec | null = null;
  private bouncedYet = false;
  private creaseSignaled = false;
  private shotResult: {
    runs: number;
    isWicket: boolean;
    wicketType?: string;
    shotType: ShotType;
    angleDeg: number;
  } | null = null;
  private swingProgress = 0;
  private celebrationType: 'none' | 'four' | 'six' | 'wicket' | 'fifty' | 'win' = 'none';
  private celebrationTimer = 0;
  private activeChaseFielderIdx = -1;
  private hitFlashLight!: THREE.PointLight;
  private hitFlashTimer = 0;

  constructor(container: HTMLElement, options: SceneInitOptions) {
    this.container = container;
    this.options = options;
    this.isSoftwareGl = detectSoftwareGL();
    this.clock = new THREE.Clock();

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      44,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.2,
      360
    );
    this.camera.position.set(0, 7.2, -24.5);
    this.camera.lookAt(0, 1.1, 8);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = options.timeOfDay === 'NIGHT' ? 1.15 : 1.06;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.setupLighting(options.timeOfDay);
    this.buildSkyDome(options.timeOfDay);
    this.buildFieldAndPitch();
    this.buildStumps();
    if (options.isNets) {
      this.buildNetsEnclosure();
    } else {
      this.buildStadiumBowl();
      this.buildFloodlights(options.timeOfDay);
      this.buildScoreboard();
    }
    this.buildPlayers();
    this.buildBall();
    this.buildBowlingMarker();
    this.scene.add(this.drsGroup);

    this.hitFlashLight = new THREE.PointLight(0xffedd5, 0, 12);
    this.hitFlashLight.position.set(0, 1.2, 9.5);
    this.scene.add(this.hitFlashLight);

    this.updateScoreboard({
      batTeamCode: options.battingTeam.code,
      scoreText: '0/0',
      oversText: '0.0',
      bannerText: options.isNets ? 'NETS SESSION' : `${options.battingTeam.code} vs ${options.bowlingTeam.code}`,
      accent: options.battingTeam.accentColor,
    });

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.tick();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private setupLighting(timeOfDay: TimeOfDay) {
    if (timeOfDay === 'NIGHT') {
      this.scene.background = new THREE.Color('#060c18');
      this.scene.fog = new THREE.FogExp2('#070f1f', 0.0048);

      const hemi = new THREE.HemisphereLight('#60a5fa', '#0b2919', 0.62);
      this.scene.add(hemi);

      const floodKey = new THREE.DirectionalLight('#fff7ed', 1.85);
      floodKey.position.set(32, 48, -28);
      floodKey.castShadow = !this.isSoftwareGl;
      floodKey.shadow.mapSize.set(2048, 2048);
      floodKey.shadow.camera.left = -35;
      floodKey.shadow.camera.right = 35;
      floodKey.shadow.camera.top = 35;
      floodKey.shadow.camera.bottom = -35;
      floodKey.shadow.bias = -0.0005;
      floodKey.shadow.normalBias = 0.02;
      this.scene.add(floodKey);

      const fill = new THREE.DirectionalLight('#93c5fd', 0.9);
      fill.position.set(-36, 36, 30);
      this.scene.add(fill);

      const rim = new THREE.DirectionalLight('#fde68a', 0.55);
      rim.position.set(0, 26, 48);
      this.scene.add(rim);
    } else if (timeOfDay === 'DUSK') {
      this.scene.background = new THREE.Color('#1f213d');
      this.scene.fog = new THREE.FogExp2('#29243f', 0.0045);

      const hemi = new THREE.HemisphereLight('#f59e0b', '#1b3a24', 0.72);
      this.scene.add(hemi);

      const sun = new THREE.DirectionalLight('#fdba74', 2.1);
      sun.position.set(-48, 22, 34);
      sun.castShadow = !this.isSoftwareGl;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.left = -35;
      sun.shadow.camera.right = 35;
      sun.shadow.camera.top = 35;
      sun.shadow.camera.bottom = -35;
      sun.shadow.bias = -0.0005;
      this.scene.add(sun);

      const coolFill = new THREE.DirectionalLight('#7dd3fc', 0.75);
      coolFill.position.set(35, 32, -30);
      this.scene.add(coolFill);
    } else {
      // Crisp Test Cricket morning sun
      this.scene.background = new THREE.Color('#8ec5eb');
      this.scene.fog = new THREE.FogExp2('#b6d9f2', 0.0032);

      const hemi = new THREE.HemisphereLight('#e0f2fe', '#2f5e2e', 0.95);
      this.scene.add(hemi);

      const sun = new THREE.DirectionalLight('#fffbeb', 2.2);
      sun.position.set(42, 54, -26);
      sun.castShadow = !this.isSoftwareGl;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.left = -36;
      sun.shadow.camera.right = 36;
      sun.shadow.camera.top = 36;
      sun.shadow.camera.bottom = -36;
      sun.shadow.bias = -0.0005;
      this.scene.add(sun);

      const fill = new THREE.DirectionalLight('#bae6fd', 0.65);
      fill.position.set(-34, 24, 38);
      this.scene.add(fill);
    }
  }

  private buildSkyDome(timeOfDay: TimeOfDay) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    if (timeOfDay === 'NIGHT') {
      grad.addColorStop(0, '#020617');
      grad.addColorStop(0.55, '#0b1730');
      grad.addColorStop(1, '#152744');
    } else if (timeOfDay === 'DUSK') {
      grad.addColorStop(0, '#171c3a');
      grad.addColorStop(0.45, '#59335e');
      grad.addColorStop(0.75, '#d97736');
      grad.addColorStop(1, '#f4b97c');
    } else {
      grad.addColorStop(0, '#2563eb');
      grad.addColorStop(0.5, '#7cc0f5');
      grad.addColorStop(1, '#e6f4ff');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    if (timeOfDay === 'NIGHT') {
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      for (let i = 0; i < 160; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 140;
        ctx.fillRect(x, y, Math.random() < 0.2 ? 2 : 1, Math.random() < 0.2 ? 2 : 1);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(220, 32, 16),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
    );
    this.scene.add(sky);
  }

  private createTurfTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 1024;
    const ctx = c.getContext('2d')!;
    const stripes = 18;
    const sw = 1024 / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#1b6d2e' : '#217e36';
      ctx.fillRect(i * sw, 0, sw, 1024);
    }
    // Cross subtle ring stripes
    ctx.globalAlpha = 0.08;
    for (let j = 0; j < stripes; j++) {
      if (j % 2 === 0) {
        ctx.fillStyle = '#0e421a';
        ctx.fillRect(0, j * sw, 1024, sw);
      }
    }
    ctx.globalAlpha = 1;
    // Fine grass grain noise
    for (let i = 0; i < 24000; i++) {
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  private createPitchTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 1024;
    const ctx = c.getContext('2d')!;

    // Dry rolled clay base
    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, '#c0aa7c');
    grad.addColorStop(0.18, '#d4bf92');
    grad.addColorStop(0.5, '#dcc79c');
    grad.addColorStop(0.82, '#d4bf92');
    grad.addColorStop(1, '#c0aa7c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 1024);

    // Subtle organic grain & cracks
    for (let i = 0; i < 7000; i++) {
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(92,69,36,0.08)' : 'rgba(255,248,225,0.08)';
      ctx.fillRect(Math.random() * 512, Math.random() * 1024, 2, 3);
    }

    // Bowler footmarks rough patches
    const rough = (rx: number, ry: number, rw: number, rh: number) => {
      const g = ctx.createRadialGradient(rx, ry, 4, rx, ry, rw);
      g.addColorStop(0, 'rgba(94,72,40,0.42)');
      g.addColorStop(1, 'rgba(94,72,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(rx, ry, rw, rh, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    rough(190, 175, 42, 65);
    rough(322, 845, 42, 65);
    rough(256, 280, 48, 42);
    rough(256, 740, 48, 42);

    // Crisp white chalk crease markings
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 10;
    // South crease (batter)
    ctx.beginPath();
    ctx.moveTo(42, 920);
    ctx.lineTo(470, 920);
    ctx.moveTo(10, 845);
    ctx.lineTo(502, 845);
    ctx.moveTo(74, 845);
    ctx.lineTo(74, 965);
    ctx.moveTo(438, 845);
    ctx.lineTo(438, 965);
    // North crease (bowler)
    ctx.moveTo(42, 104);
    ctx.lineTo(470, 104);
    ctx.moveTo(10, 179);
    ctx.lineTo(502, 179);
    ctx.moveTo(74, 179);
    ctx.lineTo(74, 59);
    ctx.moveTo(438, 179);
    ctx.lineTo(438, 59);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    return tex;
  }

  private buildFieldAndPitch() {
    // Extended outdoor terrain so no void ever shows
    const outerGround = new THREE.Mesh(
      new THREE.CircleGeometry(180, 48),
      new THREE.MeshStandardMaterial({ color: '#14331d', roughness: 0.98 })
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.06;
    this.scene.add(outerGround);

    // Main lush striped oval turf
    const turfTex = this.createTurfTexture();
    const field = new THREE.Mesh(
      new THREE.CircleGeometry(72, 64),
      new THREE.MeshStandardMaterial({
        map: turfTex,
        roughness: 0.9,
        metalness: 0.0,
      })
    );
    field.rotation.x = -Math.PI / 2;
    field.receiveShadow = true;
    this.scene.add(field);

    // 22-yard cricket pitch strip
    const pitchTex = this.createPitchTexture();
    const pitch = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 22.8),
      new THREE.MeshStandardMaterial({
        map: pitchTex,
        roughness: 0.88,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 0.025;
    pitch.receiveShadow = true;
    this.scene.add(pitch);

    // 30-yard dashed fielding circle
    const circlePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      circlePts.push(new THREE.Vector3(Math.cos(a) * 27.5, 0.04, Math.sin(a) * 27.5));
    }
    const circleLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(circlePts),
      new THREE.LineDashedMaterial({ color: '#f8fafc', dashSize: 1.2, gapSize: 0.9, opacity: 0.72, transparent: true })
    );
    circleLine.computeLineDistances();
    this.scene.add(circleLine);

    if (!this.options.isNets) {
      // White boundary rope
      const ropePts: THREE.Vector3[] = [];
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * Math.PI * 2;
        ropePts.push(new THREE.Vector3(Math.cos(a) * 62, 0.08, Math.sin(a) * 62));
      }
      const rope = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ropePts, true), 96, 0.14, 8, true),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 })
      );
      this.scene.add(rope);

      // LED perimeter advertising boards
      const c = document.createElement('canvas');
      c.width = 1024;
      c.height = 96;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#09152b';
      ctx.fillRect(0, 0, 1024, 96);
      const colors = [this.options.homeTeam.primaryColor, this.options.awayTeam.primaryColor, '#f59e0b', '#10b981'];
      const words = ['IC24 ULTIMATE', this.options.homeTeam.code, 'DRS LIVE', this.options.awayTeam.code, 'BROADCAST 4K', 'WORLD CRICKET'];
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = colors[i % colors.length];
        ctx.fillRect(i * 170 + 6, 8, 158, 80);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 26px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(words[i], i * 170 + 85, 58);
      }
      const ledTex = new THREE.CanvasTexture(c);
      ledTex.colorSpace = THREE.SRGBColorSpace;
      ledTex.wrapS = THREE.RepeatWrapping;
      ledTex.repeat.set(8, 1);

      this.ledBannerMat = new THREE.MeshStandardMaterial({
        map: ledTex,
        emissiveMap: ledTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: this.options.timeOfDay === 'NIGHT' ? 0.85 : 0.25,
        roughness: 0.35,
        side: THREE.DoubleSide,
      });

      const ledRing = new THREE.Mesh(
        new THREE.CylinderGeometry(64.5, 64.5, 1.35, 72, 1, true),
        this.ledBannerMat
      );
      ledRing.position.y = 0.68;
      this.scene.add(ledRing);

      // Sightscreens behind both ends
      const screenMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 });
      const screenFrame = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.5 });
      [-59.5, 59.5].forEach((zPos) => {
        const sg = new THREE.Group();
        const panel = new THREE.Mesh(new THREE.BoxGeometry(11, 5.2, 0.35), screenMat);
        panel.position.y = 2.8;
        const base = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.4, 1.1), screenFrame);
        base.position.y = 0.2;
        sg.add(panel, base);
        sg.position.set(0, 0, zPos);
        this.scene.add(sg);
      });
    }
  }

  private buildStumpSet(zPos: number): StumpRig {
    const stumpMat = new THREE.MeshStandardMaterial({ color: '#f1d9a7', roughness: 0.42 });
    const bailMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#991b1b', emissiveIntensity: 0.2, roughness: 0.35 });
    const stumps: THREE.Mesh[] = [];
    const bails: THREE.Mesh[] = [];
    const xs = [-0.115, 0, 0.115];

    xs.forEach((x) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.72, 10), stumpMat);
      m.position.set(x, 0.36, zPos);
      m.castShadow = !this.isSoftwareGl;
      this.scene.add(m);
      stumps.push(m);
    });

    [-0.058, 0.058].forEach((bx) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.105, 8), bailMat);
      b.rotation.z = Math.PI / 2;
      b.position.set(bx, 0.735, zPos);
      this.scene.add(b);
      bails.push(b);
    });

    return {
      stumps,
      bails,
      homePos: new THREE.Vector3(0, 0, zPos),
      velocities: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
      angVel: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
      scattered: false,
    };
  }

  private buildStumps() {
    this.northStumps = this.buildStumpSet(-10.06);
    this.southStumps = this.buildStumpSet(10.06);
  }

  private resetStumps(rig: StumpRig) {
    rig.scattered = false;
    const xs = [-0.115, 0, 0.115];
    rig.stumps.forEach((s, i) => {
      s.position.set(xs[i], 0.36, rig.homePos.z);
      s.rotation.set(0, 0, 0);
      rig.velocities[i].set(0, 0, 0);
      rig.angVel[i].set(0, 0, 0);
    });
    const bxs = [-0.058, 0.058];
    rig.bails.forEach((b, i) => {
      b.position.set(bxs[i], 0.735, rig.homePos.z);
      b.rotation.set(0, 0, Math.PI / 2);
      rig.velocities[3 + i].set(0, 0, 0);
      rig.angVel[3 + i].set(0, 0, 0);
    });
  }

  private scatterStumps(rig: StumpRig) {
    rig.scattered = true;
    rig.stumps.forEach((_, i) => {
      rig.velocities[i].set((Math.random() - 0.5) * 4.5, 2.2 + Math.random() * 2.4, 3.8 + Math.random() * 4.5);
      rig.angVel[i].set(6 + Math.random() * 8, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 8);
    });
    rig.bails.forEach((_, i) => {
      rig.velocities[3 + i].set((Math.random() - 0.5) * 8.5, 5.2 + Math.random() * 3.5, 5.5 + Math.random() * 6.5);
      rig.angVel[3 + i].set(14, 12, 16);
    });
  }

  private buildNetsEnclosure() {
    const netMat = new THREE.MeshStandardMaterial({
      color: '#15803d',
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      roughness: 0.9,
      depthWrite: false,
    });
    const poleMat = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.8, roughness: 0.3 });

    // Side net walls
    [-3.4, 3.4].forEach((x) => {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(29, 4.4), netMat);
      wall.rotation.y = Math.PI / 2;
      wall.position.set(x, 2.2, 0);
      this.scene.add(wall);

      for (let z = -14; z <= 14; z += 7) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 4.6, 8), poleMat);
        pole.position.set(x, 2.3, z);
        this.scene.add(pole);
      }
    });

    // Back net behind keeper & roof net
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 4.4), netMat);
    backWall.position.set(0, 2.2, 14.5);
    this.scene.add(backWall);

    const roof = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 29), netMat);
    roof.rotation.x = Math.PI / 2;
    roof.position.set(0, 4.4, 0);
    this.scene.add(roof);
  }

  private buildStadiumBowl() {
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.86, side: THREE.DoubleSide });
    const tierMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.82, side: THREE.DoubleSide });
    const roofMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.35,
      metalness: 0.35,
      side: THREE.DoubleSide,
    });

    // 3 stepped grandstand bowl rings
    for (let t = 0; t < 3; t++) {
      const rBot = 67 + t * 5.2;
      const rTop = rBot + 4.8;
      const yBot = 1.1 + t * 4.8;
      const yTop = yBot + 4.6;
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(rTop, rBot, yTop - yBot, 56, 1, true),
        t % 2 === 0 ? concreteMat : tierMat
      );
      bowl.position.y = (yBot + yTop) / 2;
      this.scene.add(bowl);

      // Fascia accent strip
      const fascia = new THREE.Mesh(
        new THREE.TorusGeometry(rBot, 0.25, 8, 64),
        new THREE.MeshStandardMaterial({
          color: t === 1 ? '#f59e0b' : '#38bdf8',
          emissive: t === 1 ? '#b45309' : '#0284c7',
          emissiveIntensity: this.options.timeOfDay === 'NIGHT' ? 0.55 : 0.12,
          roughness: 0.3,
        })
      );
      fascia.rotation.x = Math.PI / 2;
      fascia.position.y = yBot + 0.1;
      this.scene.add(fascia);
    }

    // Sweeping canopy roof ring
    const canopy = new THREE.Mesh(new THREE.RingGeometry(68, 86, 64), roofMat);
    canopy.rotation.x = Math.PI / 2;
    canopy.position.y = 17.5;
    this.scene.add(canopy);

    // Instanced cheering crowd spectators across all 3 tiers
    const specGeo = new THREE.BoxGeometry(0.65, 1.1, 0.45);
    const specMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 });
    this.crowdMesh = new THREE.InstancedMesh(specGeo, specMat, this.crowdCount);
    const palette = [
      this.options.homeTeam.primaryColor,
      this.options.awayTeam.primaryColor,
      '#f8fafc',
      '#f59e0b',
      '#38bdf8',
      '#10b981',
      '#ef4444',
    ];
    for (let i = 0; i < this.crowdCount; i++) {
      const tier = i % 3;
      const angle = ((i / this.crowdCount) * Math.PI * 2) + (Math.random() - 0.5) * 0.08;
      const radius = 69 + tier * 5.2 + Math.random() * 2.8;
      const y = 2.0 + tier * 4.8 + Math.random() * 2.4;
      _dummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      _dummy.lookAt(0, y, 0);
      _dummy.scale.set(0.85 + Math.random() * 0.3, 0.85 + Math.random() * 0.35, 1);
      _dummy.updateMatrix();
      this.crowdMesh.setMatrixAt(i, _dummy.matrix);
      this.crowdBaseMatrices.push(_dummy.matrix.clone());
      _color.set(palette[i % palette.length]);
      this.crowdMesh.setColorAt(i, _color);
    }
    this.crowdMesh.instanceMatrix.needsUpdate = true;
    if (this.crowdMesh.instanceColor) this.crowdMesh.instanceColor.needsUpdate = true;
    this.crowdMesh.computeBoundingSphere();
    this.scene.add(this.crowdMesh);
  }

  private buildFloodlights(timeOfDay: TimeOfDay) {
    const steelMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.78, roughness: 0.32 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: timeOfDay === 'NIGHT' ? '#fff7ed' : '#dbeafe',
      emissiveIntensity: timeOfDay === 'NIGHT' ? 2.8 : timeOfDay === 'DUSK' ? 1.4 : 0.2,
      roughness: 0.15,
    });
    const positions: Array<[number, number]> = [
      [-62, -52],
      [62, -52],
      [-62, 52],
      [62, 52],
    ];
    positions.forEach(([x, z]) => {
      const tower = new THREE.Group();
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.35, 42, 10), steelMat);
      mast.position.y = 21;
      const head = new THREE.Mesh(new THREE.BoxGeometry(10.5, 5.2, 1.4), steelMat);
      head.position.y = 42.5;
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 4.4), lampMat);
      panel.position.set(0, 42.5, 0.76);
      tower.add(mast, head, panel);
      tower.position.set(x, 0, z);
      tower.lookAt(0, 20, 0);
      this.scene.add(tower);
    });
  }

  private buildScoreboard() {
    this.scoreboardCanvas = document.createElement('canvas');
    this.scoreboardCanvas.width = 512;
    this.scoreboardCanvas.height = 192;
    this.scoreboardTex = new THREE.CanvasTexture(this.scoreboardCanvas);
    this.scoreboardTex.colorSpace = THREE.SRGBColorSpace;
    this.scoreboardTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(22, 9.2, 1.2),
      new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.6, roughness: 0.35 })
    );
    frame.position.set(0, 23.2, 74);
    this.scene.add(frame);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(20.6, 8.0),
      new THREE.MeshStandardMaterial({
        map: this.scoreboardTex,
        emissiveMap: this.scoreboardTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.9,
        roughness: 0.25,
      })
    );
    screen.position.set(0, 23.2, 73.32);
    screen.rotation.y = Math.PI;
    this.scene.add(screen);
  }

  public updateScoreboard(info: {
    batTeamCode: string;
    scoreText: string;
    oversText: string;
    bannerText: string;
    accent: string;
  }) {
    if (!this.scoreboardCanvas) return;
    const ctx = this.scoreboardCanvas.getContext('2d')!;
    ctx.fillStyle = '#07101f';
    ctx.fillRect(0, 0, 512, 192);
    ctx.fillStyle = info.accent;
    ctx.fillRect(0, 0, 512, 12);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(info.batTeamCode, 30, 68);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 66px monospace';
    ctx.fillText(info.scoreText, 165, 82);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(`OV ${info.oversText}`, 34, 130);

    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(info.bannerText.toUpperCase().slice(0, 24), 190, 146);

    this.scoreboardTex.needsUpdate = true;
  }

  private createPlayerRig(
    jerseyColor: string,
    accentColor: string,
    face: PlayerFaceConfig,
    opts: { isBatter?: boolean; isKeeper?: boolean; isUmpire?: boolean; isTestWhites?: boolean } = {}
  ): PlayerRig {
    const group = new THREE.Group();
    const shirtHex = opts.isUmpire ? '#38bdf8' : opts.isTestWhites ? '#f5f2e9' : jerseyColor;
    const pantHex = opts.isUmpire ? '#1e293b' : opts.isTestWhites ? '#f5f2e9' : jerseyColor;

    const jerseyMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.65 });
    const pantMat = new THREE.MeshStandardMaterial({ color: pantHex, roughness: 0.7 });
    const skinMat = new THREE.MeshStandardMaterial({ color: face.skinTone, roughness: 0.68 });
    const padMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.42 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.38 });
    const accentMat = new THREE.MeshStandardMaterial({ color: opts.isUmpire ? '#0f172a' : accentColor, roughness: 0.45 });

    // Torso pivot
    const torso = new THREE.Group();
    torso.position.y = 0.96;
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.25), jerseyMat);
    chest.position.y = 0.28;
    chest.castShadow = !this.isSoftwareGl;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.08, 0.26), accentMat);
    stripe.position.y = 0.44;
    torso.add(chest, stripe);

    // Head with custom procedural face CanvasTexture!
    const faceCanvas = document.createElement('canvas');
    faceCanvas.width = 256;
    faceCanvas.height = 256;
    drawPlayerFaceTexture(faceCanvas, face, shirtHex, accentColor, 'headUV');
    const faceTex = new THREE.CanvasTexture(faceCanvas);
    faceTex.colorSpace = THREE.SRGBColorSpace;
    const headMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.6 });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 16), headMat);
    head.position.y = 0.76;
    // Rotate sphere so center of canvas faces +Z
    head.rotation.y = -Math.PI / 2;
    head.castShadow = !this.isSoftwareGl;
    torso.add(head);

    let helmetGroup: THREE.Group | undefined;
    let capGroup: THREE.Group | undefined;

    if (opts.isBatter || opts.isKeeper) {
      helmetGroup = new THREE.Group();
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(0.185, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
        new THREE.MeshStandardMaterial({ color: opts.isTestWhites ? '#1e3a8a' : jerseyColor, roughness: 0.25, metalness: 0.35 })
      );
      const peak = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.025, 0.14),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.35 })
      );
      peak.position.set(0, 0.02, 0.17);
      const grille = new THREE.Mesh(
        new THREE.TorusGeometry(0.115, 0.011, 6, 12, Math.PI),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.9, roughness: 0.2 })
      );
      grille.position.set(0, -0.05, 0.125);
      grille.rotation.x = Math.PI * 0.12;
      helmetGroup.add(shell, peak, grille);
      helmetGroup.position.set(0, 0.77, 0);
      torso.add(helmetGroup);
    } else {
      capGroup = new THREE.Group();
      const crown = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        new THREE.MeshStandardMaterial({ color: opts.isUmpire ? '#f8fafc' : accentColor, roughness: 0.6 })
      );
      const brim = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.02, 0.13),
        new THREE.MeshStandardMaterial({ color: opts.isUmpire ? '#e2e8f0' : jerseyColor, roughness: 0.6 })
      );
      brim.position.set(0, 0.01, 0.16);
      capGroup.add(crown, brim);
      capGroup.position.set(0, 0.8, 0);
      torso.add(capGroup);
    }

    // Arms
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.29, 0.5, 0);
    const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.06, 0.28, 10), jerseyMat);
    lSleeve.position.y = -0.14;
    const lFore = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.048, 0.28, 10), skinMat);
    lFore.position.y = -0.4;
    const lGlove = new THREE.Mesh(
      new THREE.BoxGeometry(0.095, 0.11, 0.095),
      opts.isBatter || opts.isKeeper ? padMat : skinMat
    );
    lGlove.position.y = -0.56;
    leftArm.add(lSleeve, lFore, lGlove);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.29, 0.5, 0);
    const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.06, 0.28, 10), jerseyMat);
    rSleeve.position.y = -0.14;
    const rFore = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.048, 0.28, 10), skinMat);
    rFore.position.y = -0.4;
    const rGlove = new THREE.Mesh(
      new THREE.BoxGeometry(0.095, 0.11, 0.095),
      opts.isBatter || opts.isKeeper ? padMat : skinMat
    );
    rGlove.position.y = -0.56;
    rightArm.add(rSleeve, rFore, rGlove);

    let bat: THREE.Group | undefined;
    if (opts.isBatter) {
      bat = new THREE.Group();
      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.32, 8),
        new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.7 })
      );
      handle.position.y = -0.12;
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.115, 0.58, 0.045),
        new THREE.MeshStandardMaterial({ color: '#e6c28b', roughness: 0.48 })
      );
      blade.position.y = -0.55;
      blade.castShadow = !this.isSoftwareGl;
      const sticker = new THREE.Mesh(
        new THREE.BoxGeometry(0.117, 0.16, 0.048),
        new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.35 })
      );
      sticker.position.y = -0.44;
      bat.add(handle, blade, sticker);
      bat.position.set(0, -0.56, 0.04);
      bat.rotation.x = 0.28;
      rightArm.add(bat);
    }

    torso.add(leftArm, rightArm);

    // Legs
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.13, 0.94, 0);
    const lThigh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.46, 10), pantMat);
    lThigh.position.y = -0.23;
    const lShin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.072, 0.44, 10),
      opts.isBatter || opts.isKeeper ? padMat : pantMat
    );
    lShin.position.y = -0.66;
    const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.26), shoeMat);
    lShoe.position.set(0, -0.89, 0.05);
    leftLeg.add(lThigh, lShin, lShoe);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.13, 0.94, 0);
    const rThigh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.46, 10), pantMat);
    rThigh.position.y = -0.23;
    const rShin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.072, 0.44, 10),
      opts.isBatter || opts.isKeeper ? padMat : pantMat
    );
    rShin.position.y = -0.66;
    const rShoe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.26), shoeMat);
    rShoe.position.set(0, -0.89, 0.05);
    rightLeg.add(rThigh, rShin, rShoe);

    group.add(torso, leftLeg, rightLeg);

    // Soft grounding contact shadow
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 16),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.3, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.032;
    group.add(shadow);

    return {
      group,
      torso,
      head,
      headMat,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      bat,
      jerseyMat,
      helmetGroup,
      capGroup,
      basePos: new THREE.Vector3(),
      baseRotY: 0,
    };
  }

  private buildPlayers() {
    const isTestWhites = this.options.format === 'TEST';

    this.strikerRig = this.createPlayerRig(
      this.options.battingTeam.primaryColor,
      this.options.battingTeam.accentColor,
      this.options.strikerFace,
      { isBatter: true, isTestWhites }
    );
    this.strikerRig.group.position.set(0.58, 0, 9.2);
    this.strikerRig.basePos.copy(this.strikerRig.group.position);
    this.strikerRig.group.rotation.y = Math.PI - 0.12;
    this.strikerRig.baseRotY = this.strikerRig.group.rotation.y;
    this.scene.add(this.strikerRig.group);

    this.nonStrikerRig = this.createPlayerRig(
      this.options.battingTeam.primaryColor,
      this.options.battingTeam.accentColor,
      this.options.strikerFace,
      { isBatter: true, isTestWhites }
    );
    this.nonStrikerRig.group.position.set(-1.35, 0, -9.2);
    this.nonStrikerRig.basePos.copy(this.nonStrikerRig.group.position);
    this.nonStrikerRig.group.rotation.y = 0.35;
    this.nonStrikerRig.baseRotY = 0.35;
    this.scene.add(this.nonStrikerRig.group);

    this.bowlerRig = this.createPlayerRig(
      this.options.bowlingTeam.primaryColor,
      this.options.bowlingTeam.accentColor,
      this.options.bowlerFace,
      { isTestWhites }
    );
    this.bowlerRig.group.position.set(0.72, 0, -17.5);
    this.bowlerRig.basePos.copy(this.bowlerRig.group.position);
    this.bowlerRig.baseRotY = 0;
    this.scene.add(this.bowlerRig.group);

    this.keeperRig = this.createPlayerRig(
      this.options.bowlingTeam.primaryColor,
      this.options.bowlingTeam.accentColor,
      this.options.bowlerFace,
      { isKeeper: true, isTestWhites }
    );
    this.keeperRig.group.position.set(0, 0, 12.6);
    this.keeperRig.torso.position.y = 0.72; // crouch stance
    this.keeperRig.basePos.copy(this.keeperRig.group.position);
    this.keeperRig.group.rotation.y = Math.PI;
    this.keeperRig.baseRotY = Math.PI;
    this.scene.add(this.keeperRig.group);

    this.umpireRig = this.createPlayerRig('#38bdf8', '#0f172a', this.options.bowlerFace, { isUmpire: true });
    this.umpireRig.group.position.set(-0.2, 0, -13.2);
    this.umpireRig.basePos.copy(this.umpireRig.group.position);
    this.scene.add(this.umpireRig.group);

    if (!this.options.isNets) {
      const fielderCoords: Array<[number, number]> = [
        [-2.8, 12.1], // First slip
        [18, 14], // Cover
        [-19, 13], // Mid-wicket
        [11, 28], // Long-off
        [-12, 29], // Long-on
        [31, -2], // Point
        [-30, -3], // Square leg
        [40, 26], // Deep cover
        [-38, 28], // Deep mid-wicket
      ];
      fielderCoords.forEach(([fx, fz], idx) => {
        const fFace = this.options.bowlingTeam.players[idx % this.options.bowlingTeam.players.length]?.face ?? this.options.bowlerFace;
        const rig = this.createPlayerRig(
          this.options.bowlingTeam.primaryColor,
          this.options.bowlingTeam.accentColor,
          fFace,
          { isTestWhites }
        );
        rig.group.position.set(fx, 0, fz);
        rig.basePos.set(fx, 0, fz);
        rig.group.lookAt(0, 0, 9);
        rig.baseRotY = rig.group.rotation.y;
        this.scene.add(rig.group);
        this.fielders.push(rig);
      });
    }
  }

  private buildBall() {
    const ballColor = this.options.format === 'TEST' ? '#9b1c1c' : '#f8fafc';
    const ballGeo = new THREE.SphereGeometry(0.068, 16, 16);
    const ballMat = new THREE.MeshPhysicalMaterial({
      color: ballColor,
      roughness: 0.28,
      metalness: 0.05,
      clearcoat: 0.85,
      clearcoatRoughness: 0.2,
    });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this.ballMesh.castShadow = !this.isSoftwareGl;
    this.ballMesh.position.copy(this.ballPos);

    // Stitched seam ring
    const seam = new THREE.Mesh(
      new THREE.TorusGeometry(0.069, 0.008, 6, 20),
      new THREE.MeshStandardMaterial({ color: this.options.format === 'TEST' ? '#f8fafc' : '#b91c1c', roughness: 0.6 })
    );
    this.ballMesh.add(seam);
    this.scene.add(this.ballMesh);

    this.ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.14, 12),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.42, depthWrite: false })
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.set(0, 0.036, 0);
    this.scene.add(this.ballShadow);

    this.ballTrailMesh = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: this.options.format === 'TEST' ? '#fca5a5' : '#fde047', transparent: true, opacity: 0.72 })
    );
    this.scene.add(this.ballTrailMesh);
  }

  private buildBowlingMarker() {
    this.bowlingMarker = new THREE.Group();
    const outer = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.56, 28),
      new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    outer.rotation.x = -Math.PI / 2;
    const inner = new THREE.Mesh(
      new THREE.CircleGeometry(0.22, 20),
      new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
    );
    inner.rotation.x = -Math.PI / 2;
    this.bowlingMarker.add(outer, inner);
    this.bowlingMarker.position.set(0.15, 0.045, 5.2);
    this.bowlingMarker.visible = false;
    this.scene.add(this.bowlingMarker);
  }

  public setBowlingMarker(line: number, length: number, visible: boolean) {
    this.bowlingMarker.visible = visible;
    this.bowlingMarker.position.set(line * 1.15, 0.045, 8.8 - length * 7.8);
  }

  public updateFacesAndTeams(battingTeam: Team, bowlingTeam: Team, strikerFace: PlayerFaceConfig, bowlerFace: PlayerFaceConfig) {
    const isTestWhites = this.options.format === 'TEST';
    this.options.battingTeam = battingTeam;
    this.options.bowlingTeam = bowlingTeam;

    const batHex = isTestWhites ? '#f5f2e9' : battingTeam.primaryColor;
    const bowlHex = isTestWhites ? '#f5f2e9' : bowlingTeam.primaryColor;

    this.strikerRig.jerseyMat.color.set(batHex);
    this.nonStrikerRig.jerseyMat.color.set(batHex);
    this.bowlerRig.jerseyMat.color.set(bowlHex);
    this.keeperRig.jerseyMat.color.set(bowlHex);
    this.fielders.forEach((f) => f.jerseyMat.color.set(bowlHex));

    const applyFace = (rig: PlayerRig, face: PlayerFaceConfig, shirt: string, accent: string) => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      drawPlayerFaceTexture(c, face, shirt, accent, 'headUV');
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      rig.headMat.map?.dispose();
      rig.headMat.map = tex;
      rig.headMat.needsUpdate = true;
    };
    applyFace(this.strikerRig, strikerFace, batHex, battingTeam.accentColor);
    applyFace(this.bowlerRig, bowlerFace, bowlHex, bowlingTeam.accentColor);
  }

  public setCameraPreset(preset: CameraPreset) {
    this.cameraPreset = preset;
    this.customCameraGoal = null;
  }

  public startDelivery(spec: DeliverySpec) {
    this.clearDRS();
    this.resetStumps(this.southStumps);
    this.resetStumps(this.northStumps);
    this.currentDelivery = spec;
    this.shotResult = null;
    this.animMode = 'runup';
    this.animTime = 0;
    this.bouncedYet = false;
    this.creaseSignaled = false;
    this.activeChaseFielderIdx = -1;
    this.celebrationType = 'none';
    this.ballTrailPoints = [];
    this.bowlingMarker.visible = false;

    this.bowlerRig.group.position.copy(this.bowlerRig.basePos);
    this.strikerRig.group.position.copy(this.strikerRig.basePos);
    this.strikerRig.group.rotation.y = this.strikerRig.baseRotY;
    this.strikerRig.rightArm.rotation.set(0, 0, 0);
    this.strikerRig.leftArm.rotation.set(0, 0, 0);
    this.umpireRig.rightArm.rotation.set(0, 0, 0);
    this.fielders.forEach((f) => {
      f.group.position.copy(f.basePos);
      f.group.rotation.y = f.baseRotY;
    });
    this.options.onDeliveryPhase?.('runup');
  }

  public triggerShot(params: {
    shotType: ShotType;
    angleDeg: number;
    runs: number;
    isWicket: boolean;
    wicketType?: string;
  }) {
    this.shotResult = params;
    this.swingProgress = 0.01;
    this.hitFlashLight.intensity = params.isWicket ? 0 : 12;
    this.hitFlashTimer = 0.16;

    if (params.isWicket && params.wicketType === 'BOWLED') {
      this.scatterStumps(this.southStumps);
      this.options.onBallImpact?.('stumps');
      this.startCelebration('wicket');
      this.animMode = 'celebration';
      return;
    }

    // Launch ball based on shot direction & outcome
    const rad = THREE.MathUtils.degToRad(params.angleDeg);
    const dirX = Math.sin(rad);
    const dirZ = -Math.cos(rad); // angle 0 = straight back past bowler (-Z)

    let speed = 14;
    let loftY = 1.4;
    if (params.runs === 6) {
      speed = 32;
      loftY = 16.5;
      this.options.onBallImpact?.('bat');
    } else if (params.runs === 4) {
      speed = 34;
      loftY = params.shotType === 'LOFT' ? 7.5 : 0.85;
      this.options.onBallImpact?.('bat');
    } else if (params.isWicket) {
      speed = params.wicketType === 'CAUGHT' ? 19 : 8;
      loftY = params.wicketType === 'CAUGHT' ? 11 : 1.5;
      this.options.onBallImpact?.('bat');
    } else if (params.runs > 0) {
      speed = params.shotType === 'PUSH' ? 13 : 20;
      loftY = params.shotType === 'LOFT' ? 6.5 : 0.9;
      this.options.onBallImpact?.('bat');
    } else {
      speed = 4.5;
      loftY = 0.5;
      this.options.onBallImpact?.('bat');
    }

    this.ballPos.set(0.1, 0.72, 9.2);
    this.ballVel.set(dirX * speed, loftY, dirZ * speed);
    this.ballTrailPoints = [];
    this.animMode = 'shot_flight';
    this.animTime = 0;

    // Pick closest fielder to chase
    if (this.fielders.length > 0 && params.runs < 6) {
      let best = 0;
      let bestDot = -999;
      this.fielders.forEach((f, idx) => {
        const fx = f.basePos.x;
        const fz = f.basePos.z - 9;
        const len = Math.hypot(fx, fz) || 1;
        const dot = (fx / len) * dirX + (fz / len) * dirZ;
        if (dot > bestDot) {
          bestDot = dot;
          best = idx;
        }
      });
      this.activeChaseFielderIdx = best;
    }
  }

  public startCelebration(type: 'four' | 'six' | 'wicket' | 'fifty' | 'win') {
    this.celebrationType = type;
    this.celebrationTimer = type === 'win' ? 6 : 3.2;
    this.crowdJumpEnergy = type === 'six' || type === 'win' ? 1.0 : type === 'wicket' ? 0.9 : 0.65;

    if (type === 'wicket') {
      this.umpireRig.rightArm.rotation.x = Math.PI; // Raised finger!
    }
    if (type === 'six' || type === 'win' || type === 'fifty') {
      this.spawnFireworks(new THREE.Vector3(-18, 19, 32), '#facc15');
      this.spawnFireworks(new THREE.Vector3(18, 22, 34), '#38bdf8');
      this.spawnFireworks(new THREE.Vector3(0, 25, 38), '#10b981');
    }
  }

  private spawnFireworks(origin: THREE.Vector3, colorHex: string) {
    const count = 90;
    const positions = new Float32Array(count * 3);
    const vels = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = origin.x;
      positions[i * 3 + 1] = origin.y;
      positions[i * 3 + 2] = origin.z;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = 6 + Math.random() * 14;
      vels[i * 3] = Math.sin(phi) * Math.cos(theta) * spd;
      vels[i * 3 + 1] = Math.cos(phi) * spd + 3;
      vels[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * spd;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: colorHex,
      size: 0.95,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.particles.push({ points, velocities: vels, life: 0, maxLife: 2.1 });
  }

  public showDRS(data: DRSReviewData) {
    this.clearDRS();
    this.animMode = 'drs';
    this.cameraPreset = 'DRS';

    const releasePt = new THREE.Vector3(0.45, 2.05, -9.8);
    const pitchPt = new THREE.Vector3(data.pitchPoint.x, 0.05, data.pitchPoint.z);
    const impactPt = new THREE.Vector3(data.impactPoint.x, data.impactPoint.y, data.impactPoint.z);
    const stumpPt = new THREE.Vector3(data.stumpPoint.x, data.stumpPoint.y, 10.06);

    const statusColor = (val: string) =>
      val === 'HITTING' || val === 'IN_LINE' ? '#ef4444' : val === 'UMPIRES_CALL' ? '#f59e0b' : '#22c55e';

    // 1. Blue actual trajectory before impact
    const curve1 = new THREE.CatmullRomCurve3([releasePt, pitchPt, impactPt]);
    const tube1 = new THREE.Mesh(
      new THREE.TubeGeometry(curve1, 32, 0.065, 10, false),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' })
    );
    this.drsGroup.add(tube1);

    // 2. Predicted path to stumps
    const curve2 = new THREE.CatmullRomCurve3([impactPt, stumpPt]);
    const tube2 = new THREE.Mesh(
      new THREE.TubeGeometry(curve2, 20, 0.068, 10, false),
      new THREE.MeshBasicMaterial({ color: statusColor(data.wickets) })
    );
    this.drsGroup.add(tube2);

    // 3. Pitch ring & Impact glowing orb
    const pitchRing = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.28, 24),
      new THREE.MeshBasicMaterial({ color: statusColor(data.pitching), side: THREE.DoubleSide })
    );
    pitchRing.rotation.x = -Math.PI / 2;
    pitchRing.position.set(pitchPt.x, 0.055, pitchPt.z);
    this.drsGroup.add(pitchRing);

    const impactOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 16, 16),
      new THREE.MeshBasicMaterial({ color: statusColor(data.impact) })
    );
    impactOrb.position.copy(impactPt);
    this.drsGroup.add(impactOrb);

    // 4. Translucent stumps zone highlight
    const zone = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.78, 0.14),
      new THREE.MeshBasicMaterial({
        color: statusColor(data.wickets),
        transparent: true,
        opacity: 0.42,
      })
    );
    zone.position.set(0, 0.39, 10.06);
    this.drsGroup.add(zone);
  }

  public clearDRS() {
    while (this.drsGroup.children.length > 0) {
      const child = this.drsGroup.children[0] as THREE.Mesh;
      this.drsGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    }
    if (this.cameraPreset === 'DRS') {
      this.cameraPreset = 'BROADCAST';
    }
  }

  private updateStumpPhysics(rig: StumpRig, dt: number) {
    if (!rig.scattered) return;
    rig.stumps.forEach((s, i) => {
      rig.velocities[i].y -= 14 * dt;
      s.position.addScaledVector(rig.velocities[i], dt);
      if (s.position.y < 0.06) {
        s.position.y = 0.06;
        rig.velocities[i].y *= -0.35;
        rig.velocities[i].x *= 0.75;
        rig.velocities[i].z *= 0.75;
      }
      s.rotation.x += rig.angVel[i].x * dt;
      s.rotation.z += rig.angVel[i].z * dt;
    });
    rig.bails.forEach((b, i) => {
      rig.velocities[3 + i].y -= 15 * dt;
      b.position.addScaledVector(rig.velocities[3 + i], dt);
      if (b.position.y < 0.03) {
        b.position.y = 0.03;
        rig.velocities[3 + i].y *= -0.38;
        rig.velocities[3 + i].x *= 0.72;
        rig.velocities[3 + i].z *= 0.72;
      }
      b.rotation.x += rig.angVel[3 + i].x * dt;
      b.rotation.y += rig.angVel[3 + i].y * dt;
    });
  }

  private updateCamera(dt: number) {
    if (this.customCameraGoal) {
      _targetPos.copy(this.customCameraGoal.pos);
      _targetLook.copy(this.customCameraGoal.look);
    } else if (this.cameraPreset === 'DRS') {
      _targetPos.set(0.3, 2.35, 2.2);
      _targetLook.set(0, 0.55, 10.2);
    } else if (this.cameraPreset === 'CELEBRATION' || (this.celebrationTimer > 0 && this.celebrationType === 'wicket')) {
      const a = this.clock.getElapsedTime() * 0.55;
      _targetPos.set(Math.sin(a) * 14, 4.2, 6 + Math.cos(a) * 14);
      _targetLook.set(0, 1.35, 9);
    } else if (this.cameraPreset === 'BATTING') {
      _targetPos.set(0.25, 2.3, 13.8);
      _targetLook.set(0, 0.9, -4);
    } else if (this.cameraPreset === 'BOWLING') {
      _targetPos.set(0.95, 3.2, -21);
      _targetLook.set(0, 0.8, 9.5);
    } else if (this.cameraPreset === 'DYNAMIC' && this.animMode === 'shot_flight') {
      _targetPos.set(this.ballPos.x * 0.55 + 4, Math.max(4.5, this.ballPos.y + 5.5), this.ballPos.z * 0.45 - 16);
      _targetLook.copy(this.ballPos);
    } else {
      // Classic TV Broadcast behind bowler's arm
      _targetPos.set(this.animMode === 'shot_flight' ? this.ballPos.x * 0.25 : 0, 6.2, this.options.isNets ? -17.5 : -22.5);
      if (this.animMode === 'shot_flight') {
        _targetLook.set(this.ballPos.x * 0.72, Math.max(0.8, this.ballPos.y * 0.45), this.ballPos.z * 0.72);
      } else {
        _targetLook.set(0, 1.0, 9.0);
      }
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetPos.x, 4.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetPos.y, 4.5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetPos.z, 4.5, dt);

    _camLook.x = THREE.MathUtils.damp(_camLook.x, _targetLook.x, 5.2, dt);
    _camLook.y = THREE.MathUtils.damp(_camLook.y, _targetLook.y, 5.2, dt);
    _camLook.z = THREE.MathUtils.damp(_camLook.z, _targetLook.z, 5.2, dt);
    this.camera.lookAt(_camLook);
  }

  private tick = () => {
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.getElapsedTime();

    // Subtle LED banner scroll
    if (this.ledBannerMat?.map) {
      this.ledBannerMat.map.offset.x = (elapsed * 0.03) % 1;
    }

    // Bat hit flash decay
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      this.hitFlashLight.intensity = Math.max(0, (this.hitFlashTimer / 0.16) * 14);
    }

    // Crowd wave celebration
    if (this.crowdMesh && this.crowdJumpEnergy > 0.01) {
      this.crowdJumpEnergy = Math.max(0, this.crowdJumpEnergy - dt * 0.25);
      for (let i = 0; i < this.crowdCount; i++) {
        _dummy.matrix.copy(this.crowdBaseMatrices[i]);
        _dummy.matrix.decompose(_dummy.position, _dummy.quaternion, _dummy.scale);
        const hop = Math.abs(Math.sin(elapsed * 9 + i * 0.4)) * 0.65 * this.crowdJumpEnergy;
        _dummy.position.y += hop;
        _dummy.updateMatrix();
        this.crowdMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.crowdMesh.instanceMatrix.needsUpdate = true;
    }

    // Update firework particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      const posAttr = p.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let k = 0; k < arr.length; k += 3) {
        p.velocities[k + 1] -= 9.8 * dt;
        arr[k] += p.velocities[k] * dt;
        arr[k + 1] += p.velocities[k + 1] * dt;
        arr[k + 2] += p.velocities[k + 2] * dt;
      }
      posAttr.needsUpdate = true;
      (p.points.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - p.life / p.maxLife);
      if (p.life >= p.maxLife) {
        this.scene.remove(p.points);
        p.points.geometry.dispose();
        (p.points.material as THREE.PointsMaterial).dispose();
        this.particles.splice(i, 1);
      }
    }

    // Animate bowler run-up -> flight -> shot -> celebration
    if (this.animMode === 'runup' && this.currentDelivery) {
      this.animTime += dt;
      const runDur = 0.85;
      const t = Math.min(1, this.animTime / runDur);
      this.bowlerRig.group.position.z = THREE.MathUtils.lerp(-17.5, -10.2, t);
      this.bowlerRig.leftLeg.rotation.x = Math.sin(this.animTime * 18) * 0.65;
      this.bowlerRig.rightLeg.rotation.x = -Math.sin(this.animTime * 18) * 0.65;
      this.bowlerRig.rightArm.rotation.x = -t * Math.PI * 1.9;
      this.bowlerRig.leftArm.rotation.x = Math.sin(this.animTime * 18) * 0.45;
      this.ballPos.set(0.55, 1.95, this.bowlerRig.group.position.z + 0.3);

      if (t >= 1) {
        this.animMode = 'flight_to_bat';
        this.animTime = 0;
        const spec = this.currentDelivery;
        const bounceZ = 8.4 - spec.length * 7.2;
        const flightTime = THREE.MathUtils.mapLinear(spec.speedKmh, 82, 152, 0.72, 0.42);
        this.ballPos.set(0.45, 2.02, -9.9);
        const vx = (spec.line * 0.72 - this.ballPos.x) / flightTime;
        const vz = (bounceZ - this.ballPos.z) / flightTime;
        const vy = (0.07 - this.ballPos.y + 0.5 * 14 * flightTime * flightTime) / flightTime;
        this.ballVel.set(vx, vy, vz);
        this.options.onDeliveryPhase?.('released');
      }
    } else if (this.animMode === 'flight_to_bat' && this.currentDelivery) {
      this.animTime += dt;
      const spec = this.currentDelivery;
      // Lateral swing before bounce
      if (!this.bouncedYet) {
        this.ballVel.x += spec.swing * 2.1 * dt;
      }
      this.ballVel.y -= 14 * dt;
      this.ballPos.addScaledVector(this.ballVel, dt);

      if (this.ballPos.y <= 0.07 && !this.bouncedYet) {
        this.bouncedYet = true;
        this.ballPos.y = 0.07;
        this.ballVel.y = Math.abs(this.ballVel.y) * (0.58 + spec.length * 0.14);
        this.ballVel.x += spec.spin * 2.8;
        this.options.onBallImpact?.('bounce');
        this.options.onDeliveryPhase?.('bounced');
      }

      if (this.ballPos.z >= 7.8 && !this.creaseSignaled) {
        this.creaseSignaled = true;
        this.options.onDeliveryPhase?.('at_crease');
      }

      if (this.ballPos.z >= 10.1 && !this.shotResult) {
        // Missed ball -> check keeper or stumps
        if (Math.abs(this.ballPos.x) < 0.19 && this.ballPos.y < 0.76) {
          this.scatterStumps(this.southStumps);
          this.options.onBallImpact?.('stumps');
          this.startCelebration('wicket');
          this.animMode = 'celebration';
        } else {
          this.animMode = 'idle';
          this.options.onDeliveryPhase?.('done');
        }
      }
    } else if (this.animMode === 'shot_flight') {
      this.animTime += dt;
      this.ballVel.y -= 11.2 * dt;
      this.ballPos.addScaledVector(this.ballVel, dt);

      if (this.ballPos.y <= 0.07) {
        this.ballPos.y = 0.07;
        this.ballVel.y = Math.abs(this.ballVel.y) * 0.42;
        this.ballVel.x *= 0.93;
        this.ballVel.z *= 0.93;
      }

      // Fielder chases ball
      if (this.activeChaseFielderIdx >= 0 && this.fielders[this.activeChaseFielderIdx]) {
        const f = this.fielders[this.activeChaseFielderIdx];
        _vec3.set(this.ballPos.x - f.group.position.x, 0, this.ballPos.z - f.group.position.z);
        if (_vec3.length() > 1.2) {
          _vec3.normalize();
          f.group.position.addScaledVector(_vec3, Math.min(9.5 * dt, 0.35));
          f.group.rotation.y = Math.atan2(_vec3.x, _vec3.z);
          f.leftLeg.rotation.x = Math.sin(elapsed * 16) * 0.65;
          f.rightLeg.rotation.x = -Math.sin(elapsed * 16) * 0.65;
        }
      }

      const dist = Math.hypot(this.ballPos.x, this.ballPos.z);
      if (dist > 62 && !this.options.isNets) {
        this.options.onBallImpact?.('boundary');
        if (this.shotResult?.runs === 6) this.startCelebration('six');
        else if (this.shotResult?.runs === 4) this.startCelebration('four');
      }

      if (this.animTime > 2.35 || (this.options.isNets && this.animTime > 1.1)) {
        this.animMode = 'idle';
        this.options.onDeliveryPhase?.('done');
      }
    }

    // Batter stroke swing animation
    if (this.swingProgress > 0 && this.swingProgress < 1) {
      this.swingProgress = Math.min(1, this.swingProgress + dt * 4.2);
      const s = Math.sin(this.swingProgress * Math.PI);
      const shot = this.shotResult?.shotType ?? 'DRIVE';
      if (shot === 'LOFT') {
        this.strikerRig.rightArm.rotation.x = -s * 2.55;
        this.strikerRig.leftArm.rotation.x = -s * 2.25;
        this.strikerRig.torso.rotation.y = s * 0.65;
      } else if (shot === 'PUSH') {
        this.strikerRig.rightArm.rotation.x = -s * 0.9;
        this.strikerRig.leftArm.rotation.x = -s * 0.7;
      } else if (shot === 'DEFEND') {
        this.strikerRig.rightArm.rotation.x = -s * 0.55;
        this.strikerRig.leftArm.rotation.x = -s * 0.45;
      } else {
        this.strikerRig.rightArm.rotation.x = -s * 1.85;
        this.strikerRig.leftArm.rotation.x = -s * 1.6;
        this.strikerRig.torso.rotation.y = s * 0.42;
      }
      if (this.swingProgress >= 1) {
        this.swingProgress = 0;
        this.strikerRig.torso.rotation.y = 0;
      }
    }

    // Celebrations
    if (this.celebrationTimer > 0) {
      this.celebrationTimer -= dt;
      if (this.celebrationType === 'wicket') {
        this.bowlerRig.leftArm.rotation.x = -Math.PI * 0.85;
        this.bowlerRig.rightArm.rotation.x = -Math.PI * 0.85;
        this.bowlerRig.group.position.y = Math.abs(Math.sin(elapsed * 10)) * 0.35;
      } else if (this.celebrationType === 'fifty' || this.celebrationType === 'six' || this.celebrationType === 'win') {
        this.strikerRig.rightArm.rotation.x = -Math.PI * 0.92;
      }
      if (this.celebrationTimer <= 0) {
        this.bowlerRig.group.position.y = 0;
        this.bowlerRig.leftArm.rotation.x = 0;
        this.bowlerRig.rightArm.rotation.x = 0;
      }
    }

    // Subtle idle breathing
    this.strikerRig.torso.position.y = 0.96 + Math.sin(elapsed * 2.5) * 0.015;
    this.keeperRig.torso.position.y = 0.72 + Math.sin(elapsed * 3.1) * 0.018;

    // Update ball & trail
    this.ballMesh.position.copy(this.ballPos);
    this.ballMesh.rotation.x += dt * 18;
    this.ballShadow.position.set(this.ballPos.x, 0.036, this.ballPos.z);
    const shScale = Math.max(0.35, 1 - this.ballPos.y * 0.06);
    this.ballShadow.scale.set(shScale, shScale, 1);

    if (this.animMode === 'flight_to_bat' || this.animMode === 'shot_flight') {
      this.ballTrailPoints.push(this.ballPos.clone());
      if (this.ballTrailPoints.length > 20) this.ballTrailPoints.shift();
      this.ballTrailMesh.geometry.dispose();
      this.ballTrailMesh.geometry = new THREE.BufferGeometry().setFromPoints(this.ballTrailPoints);
    }

    this.updateStumpPhysics(this.southStumps, dt);
    this.updateStumpPhysics(this.northStumps, dt);
    this.updateCamera(dt);

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
        obj.geometry?.dispose();
        const m = obj.material;
        if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
        else m?.dispose();
      }
    });
    this.renderer.dispose();
  }
}

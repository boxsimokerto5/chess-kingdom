import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  BoardPiece,
  CameraPreset,
  LegalTarget,
  MoveAnimationEvent,
  PieceColor,
  PieceType,
} from '../types/chess';
import { soundEngine } from '../audio/soundEngine';
import { buildCartoonChessPiece, type CartoonPieceRig } from './cartoonPieces';
import { createChessArena, squareToWorld, type ArenaObjects } from './chessArena';
import { createSharedCartoonMaterials, type SharedCartoonMaterials } from './materials';
import { ParticleBurstSystem } from './particleSystem';
import { createProceduralTextures, type ProceduralTextures } from './textures';

interface ActivePiece {
  id: string;
  type: PieceType;
  color: PieceColor;
  square: string;
  rig: CartoonPieceRig;
  animState: 'idle' | 'moving' | 'captured' | 'celebrating';
  animTime: number;
  animDuration: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  isKnightJump: boolean;
  lastStepIndex: number;
  captureTriggered: boolean;
  pendingCaptureTarget?: ActivePiece;
  pendingPromotion?: PieceType;
  squashVel: number;
  squashScale: number;
}

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  classic: { pos: [0, 8.2, 8.6], target: [0, 0.2, 0.2] },
  top: { pos: [0, 11.8, 1.4], target: [0, 0, 0] },
  cinematic: { pos: [7.6, 5.4, 7.6], target: [0, 0.35, 0] },
  black: { pos: [0, 8.2, -8.6], target: [0, 0.2, -0.2] },
};

// Module-scope reusable math helpers (zero GC inside tick)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vTarget = new THREE.Vector3();

function shortestAngleDiff(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export class ChessSceneController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;

  private textures: ProceduralTextures;
  private materials: SharedCartoonMaterials;
  private arena: ArenaObjects;
  private particles: ParticleBurstSystem;

  private piecesGroup = new THREE.Group();
  private activePieces = new Map<string, ActivePiece>();
  private dyingPieces: ActivePiece[] = [];
  private pieceCounter = 0;

  // Board Highlight Meshes
  private highlightGroup = new THREE.Group();
  private selectionRing: THREE.Mesh;
  private hoverRing: THREE.Mesh;
  private checkRing: THREE.Mesh;
  private lastMoveFromMesh: THREE.Mesh;
  private lastMoveToMesh: THREE.Mesh;
  private hintFromMesh: THREE.Mesh;
  private hintToMesh: THREE.Mesh;
  private moveMarkerPool: {
    group: THREE.Group;
    pad: THREE.Mesh;
    ring: THREE.Mesh;
    isCapture: boolean;
  }[] = [];

  // Input / Raycasting
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = new THREE.Vector2();
  private pointerNDC = new THREE.Vector2();
  private lastHoverCheck = 0;
  private onSquareClick: (square: string) => void;

  // Loop & State
  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private elapsed = 0;
  private isTitleMode = true;
  private selectedSquare: string | null = null;
  private hoveredSquare: string | null = null;
  private checkSquare: string | null = null;
  private cameraTransitionActive = false;
  private targetCamPos = new THREE.Vector3(0, 8.2, 8.6);
  private targetCamLook = new THREE.Vector3(0, 0.2, 0.2);
  private cameraShake = 0;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    onSquareClick: (square: string) => void,
  ) {
    this.container = container;
    this.onSquareClick = onSquareClick;

    // 1. Software-WebGL probe
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 2. Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 3. Scene & Studio Environment Map
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9dc2e6);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 4. Camera & OrbitControls
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 160);
    this.camera.position.set(0, 6.8, 9.6);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 5.2;
    this.controls.maxDistance = 17.5;
    this.controls.minPolarAngle = 0.16;
    this.controls.maxPolarAngle = Math.PI * 0.45;
    this.controls.enablePan = false;
    this.controls.target.set(0, 0.25, 0);

    this.controls.addEventListener('start', () => {
      // Cancel scripted transition immediately when user grabs camera
      this.cameraTransitionActive = false;
    });

    // 5. Textures, Materials, Arena, Particles
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.materials = createSharedCartoonMaterials();
    this.arena = createChessArena(this.scene, this.textures, this.isSoftwareGl);
    this.particles = new ParticleBurstSystem(this.scene);

    this.scene.add(this.piecesGroup);
    this.scene.add(this.highlightGroup);

    // 6. Board Highlight Indicators
    const ringGeo = new THREE.RingGeometry(0.36, 0.46, 32);
    ringGeo.rotateX(-Math.PI / 2);

    this.selectionRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffd54f,
        transparent: true,
        opacity: 0.92,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
    this.selectionRing.position.y = 0.015;
    this.selectionRing.visible = false;

    this.hoverRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.45,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
    this.hoverRing.position.y = 0.012;
    this.hoverRing.visible = false;

    this.checkRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.48, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xff3b3b,
        transparent: true,
        opacity: 0.88,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
    this.checkRing.position.y = 0.016;
    this.checkRing.visible = false;

    const padGeo = new THREE.PlaneGeometry(0.92, 0.92);
    padGeo.rotateX(-Math.PI / 2);
    const lastMoveMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.lastMoveFromMesh = new THREE.Mesh(padGeo, lastMoveMat);
    this.lastMoveFromMesh.position.y = 0.008;
    this.lastMoveFromMesh.visible = false;

    this.lastMoveToMesh = new THREE.Mesh(padGeo, lastMoveMat);
    this.lastMoveToMesh.position.y = 0.008;
    this.lastMoveToMesh.visible = false;

    const hintMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.hintFromMesh = new THREE.Mesh(ringGeo, hintMat);
    this.hintFromMesh.position.y = 0.018;
    this.hintFromMesh.visible = false;

    this.hintToMesh = new THREE.Mesh(ringGeo, hintMat);
    this.hintToMesh.position.y = 0.018;
    this.hintToMesh.visible = false;

    this.highlightGroup.add(
      this.selectionRing,
      this.hoverRing,
      this.checkRing,
      this.lastMoveFromMesh,
      this.lastMoveToMesh,
      this.hintFromMesh,
      this.hintToMesh,
    );

    // Pre-allocate up to 32 legal move target indicators (max legal moves for one piece <= 28)
    const dotGeo = new THREE.CircleGeometry(0.18, 24).rotateX(-Math.PI / 2);
    const targetRingGeo = new THREE.RingGeometry(0.36, 0.46, 28).rotateX(-Math.PI / 2);
    for (let i = 0; i < 32; i++) {
      const group = new THREE.Group();
      const pad = new THREE.Mesh(
        dotGeo,
        new THREE.MeshBasicMaterial({
          color: 0x10b981,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        }),
      );
      pad.position.y = 0.014;
      const ring = new THREE.Mesh(
        targetRingGeo,
        new THREE.MeshBasicMaterial({
          color: 0xf43f5e,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        }),
      );
      ring.position.y = 0.015;
      group.add(pad, ring);
      group.visible = false;
      this.highlightGroup.add(group);
      this.moveMarkerPool.push({ group, pad, ring, isCapture: false });
    }

    // 7. Raycaster & Events
    this.raycaster.layers.set(1);
    this.bindEvents();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerup', this.handlePointerUp);
  }

  private unbindEvents(): void {
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerup', this.handlePointerUp);
  }

  private updateNDC(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private pickSquare(e: PointerEvent): string | null {
    this.updateNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.arena.tileMeshes, false);
    if (hits.length > 0) {
      const sq = this.arena.tileHitMap.get(hits[0].object as THREE.Mesh);
      if (sq) return sq;
    }

    // Fallback: intersect mathematical y = 0 board plane so clicking tall pieces also picks their square!
    const boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.35);
    const hitPt = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(boardPlane, hitPt)) {
      const file = Math.floor(hitPt.x + 4);
      const rank = 7 - Math.floor(hitPt.z + 4);
      if (file >= 0 && file < 8 && rank >= 0 && rank < 8) {
        return String.fromCharCode(97 + file) + String(rank + 1);
      }
    }
    return null;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos.set(e.clientX, e.clientY);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.isTitleMode) {
      this.hoverRing.visible = false;
      this.hoveredSquare = null;
      this.renderer.domElement.style.cursor = 'grab';
      return;
    }
    const now = performance.now();
    if (now - this.lastHoverCheck < 45) return;
    this.lastHoverCheck = now;

    const sq = this.pickSquare(e);
    this.hoveredSquare = sq;
    if (sq) {
      squareToWorld(sq, _vA);
      this.hoverRing.position.set(_vA.x, 0.012, _vA.z);
      this.hoverRing.visible = true;
      this.renderer.domElement.style.cursor = 'pointer';
    } else {
      this.hoverRing.visible = false;
      this.renderer.domElement.style.cursor = 'grab';
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.isTitleMode) return;
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    if (dist > 7) return; // Was a camera drag, not a click

    soundEngine.unlock();
    const sq = this.pickSquare(e);
    if (sq) {
      this.onSquareClick(sq);
    }
  };

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public setTitleMode(enabled: boolean): void {
    this.isTitleMode = enabled;
    if (!enabled) {
      this.setCameraPreset('classic');
    } else {
      this.clearHighlights();
    }
  }

  public setCameraPreset(preset: CameraPreset): void {
    const cfg = CAMERA_PRESETS[preset];
    this.targetCamPos.set(...cfg.pos);
    this.targetCamLook.set(...cfg.target);
    this.cameraTransitionActive = true;
  }

  public syncBoard(pieces: BoardPiece[]): void {
    // Reconcile pieces cleanly while preserving existing rigs when type/color match
    const nextBySquare = new Map<string, BoardPiece>();
    pieces.forEach((p) => nextBySquare.set(p.square, p));

    // Remove pieces that no longer exist at their square
    for (const [sq, active] of this.activePieces.entries()) {
      const target = nextBySquare.get(sq);
      if (!target || target.type !== active.type || target.color !== active.color) {
        this.piecesGroup.remove(active.rig.root);
        this.activePieces.delete(sq);
      }
    }

    // Add missing pieces
    for (const bp of pieces) {
      const existing = this.activePieces.get(bp.square);
      if (existing) continue;
      this.spawnPiece(bp.type, bp.color, bp.square);
    }
  }

  private spawnPiece(type: PieceType, color: PieceColor, square: string): ActivePiece {
    const id = `piece_${++this.pieceCounter}`;
    const phase = (this.pieceCounter * 0.73) % (Math.PI * 2);
    const rig = buildCartoonChessPiece(
      type,
      color,
      this.materials,
      this.textures.contactShadow,
      phase,
    );
    const pos = squareToWorld(square);
    rig.root.position.copy(pos);
    this.piecesGroup.add(rig.root);

    const active: ActivePiece = {
      id,
      type,
      color,
      square,
      rig,
      animState: 'idle',
      animTime: 0,
      animDuration: 0.45,
      startPos: pos.clone(),
      endPos: pos.clone(),
      isKnightJump: false,
      lastStepIndex: -1,
      captureTriggered: false,
      squashVel: 0,
      squashScale: 1,
    };
    this.activePieces.set(square, active);
    return active;
  }

  public playMoveAnimation(event: MoveAnimationEvent): void {
    const mover = this.activePieces.get(event.from);
    if (!mover) return;

    // Handle captured victim (might be at event.to or event.capturedSquare for en passant)
    let victim: ActivePiece | undefined;
    if (event.capturedSquare) {
      victim = this.activePieces.get(event.capturedSquare);
      if (victim) {
        this.activePieces.delete(event.capturedSquare);
      }
    }

    // Re-key mover from event.from -> event.to
    this.activePieces.delete(event.from);
    mover.square = event.to;
    this.activePieces.set(event.to, mover);

    mover.startPos.copy(mover.rig.root.position);
    squareToWorld(event.to, mover.endPos);
    const dist = mover.startPos.distanceTo(mover.endPos);
    mover.animState = 'moving';
    mover.animTime = 0;
    mover.animDuration = Math.min(0.68, Math.max(0.36, 0.28 + dist * 0.065));
    mover.isKnightJump = event.pieceType === 'n';
    mover.lastStepIndex = -1;
    mover.captureTriggered = false;
    mover.pendingCaptureTarget = victim;
    mover.pendingPromotion = event.promotedTo;

    // Castling rook slide
    if (event.rookFrom && event.rookTo) {
      const rook = this.activePieces.get(event.rookFrom);
      if (rook) {
        this.activePieces.delete(event.rookFrom);
        rook.square = event.rookTo;
        this.activePieces.set(event.rookTo, rook);
        rook.startPos.copy(rook.rig.root.position);
        squareToWorld(event.rookTo, rook.endPos);
        rook.animState = 'moving';
        rook.animTime = 0;
        rook.animDuration = 0.52;
        rook.isKnightJump = false;
        rook.lastStepIndex = -1;
        rook.captureTriggered = false;
      }
      soundEngine.playCastle();
    }

    if (event.isCheckmate) {
      this.particles.emitBurst(
        mover.endPos,
        [0xffd54f, 0x38bdf8, 0xf43f5e, 0x34d399],
        45,
        5.5,
      );
      this.cameraShake = 0.25;
      mover.animState = 'moving';
    }
  }

  public setSelectionAndMoves(
    selectedSq: string | null,
    targets: LegalTarget[],
    lastMove: { from: string; to: string } | null,
    checkSquare: string | null,
    hintMove: { from: string; to: string } | null,
  ): void {
    this.selectedSquare = selectedSq;
    this.checkSquare = checkSquare;

    if (selectedSq) {
      squareToWorld(selectedSq, _vA);
      this.selectionRing.position.set(_vA.x, 0.015, _vA.z);
      this.selectionRing.visible = true;
    } else {
      this.selectionRing.visible = false;
    }

    // Legal moves
    this.moveMarkerPool.forEach((m, idx) => {
      if (idx < targets.length) {
        const t = targets[idx];
        squareToWorld(t.to, _vA);
        m.group.position.set(_vA.x, 0, _vA.z);
        m.group.visible = true;
        m.isCapture = t.isCapture;
        m.pad.visible = !t.isCapture;
        m.ring.visible = t.isCapture;
      } else {
        m.group.visible = false;
      }
    });

    if (lastMove) {
      squareToWorld(lastMove.from, _vA);
      this.lastMoveFromMesh.position.set(_vA.x, 0.008, _vA.z);
      this.lastMoveFromMesh.visible = true;
      squareToWorld(lastMove.to, _vB);
      this.lastMoveToMesh.position.set(_vB.x, 0.008, _vB.z);
      this.lastMoveToMesh.visible = true;
    } else {
      this.lastMoveFromMesh.visible = false;
      this.lastMoveToMesh.visible = false;
    }

    if (checkSquare) {
      squareToWorld(checkSquare, _vA);
      this.checkRing.position.set(_vA.x, 0.016, _vA.z);
      this.checkRing.visible = true;
    } else {
      this.checkRing.visible = false;
    }

    if (hintMove) {
      squareToWorld(hintMove.from, _vA);
      this.hintFromMesh.position.set(_vA.x, 0.018, _vA.z);
      this.hintFromMesh.visible = true;
      squareToWorld(hintMove.to, _vB);
      this.hintToMesh.position.set(_vB.x, 0.018, _vB.z);
      this.hintToMesh.visible = true;
    } else {
      this.hintFromMesh.visible = false;
      this.hintToMesh.visible = false;
    }
  }

  public clearHighlights(): void {
    this.setSelectionAndMoves(null, [], null, null, null);
  }

  public triggerVictoryCelebration(winner: PieceColor): void {
    for (const p of this.activePieces.values()) {
      if (p.color === winner && (p.type === 'k' || p.type === 'q')) {
        p.animState = 'celebrating';
        p.animTime = 0;
        this.particles.emitBurst(
          p.rig.root.position,
          [0xffd54f, 0xfbbf24, 0x38bdf8, 0xf472b6],
          35,
          5.0,
        );
      }
    }
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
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

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsed += dt;

    this.updateCamera(dt);
    this.updateArena(dt);
    this.updatePieces(dt);
    this.particles.update(dt);

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  };

  private updateCamera(dt: number): void {
    if (this.isTitleMode) {
      const orbitAngle = this.elapsed * 0.16;
      const radius = 10.2;
      _vTarget.set(
        Math.sin(orbitAngle) * radius,
        6.2 + Math.sin(this.elapsed * 0.4) * 0.4,
        Math.cos(orbitAngle) * radius,
      );
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _vTarget.x, 3.2, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _vTarget.y, 3.2, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _vTarget.z, 3.2, dt);
      this.controls.target.set(0, 0.45, 0);
    } else if (this.cameraTransitionActive) {
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.targetCamPos.x, 6.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.targetCamPos.y, 6.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.targetCamPos.z, 6.5, dt);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.targetCamLook.x, 6.5, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.targetCamLook.y, 6.5, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.targetCamLook.z, 6.5, dt);

      if (this.camera.position.distanceTo(this.targetCamPos) < 0.04) {
        this.cameraTransitionActive = false;
      }
    }

    this.controls.update();

    if (this.cameraShake > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake * 0.7;
      this.cameraShake = THREE.MathUtils.damp(this.cameraShake, 0, 12, dt);
    }
  }

  private updateArena(dt: number): void {
    // Gentle fluttering castle banners
    for (const banner of this.arena.banners) {
      const ph = (banner.userData.phase as number) || 0;
      banner.rotation.y = Math.sin(this.elapsed * 2.8 + ph) * 0.25;
      banner.rotation.z = Math.cos(this.elapsed * 2.1 + ph) * 0.06;
    }
    this.arena.floatingMotes.rotation.y += dt * 0.04;

    // Animate board highlights gently
    if (this.selectionRing.visible) {
      const s = 1 + Math.sin(this.elapsed * 5) * 0.045;
      this.selectionRing.scale.setScalar(s);
    }
    if (this.checkRing.visible) {
      const s = 1 + Math.sin(this.elapsed * 9) * 0.08;
      this.checkRing.scale.setScalar(s);
    }
    if (this.hintFromMesh.visible) {
      const s = 1 + Math.sin(this.elapsed * 6) * 0.07;
      this.hintFromMesh.scale.setScalar(s);
      this.hintToMesh.scale.setScalar(s);
    }
  }

  private updatePieces(dt: number): void {
    const t = this.elapsed;

    for (const piece of this.activePieces.values()) {
      const rig = piece.rig;
      const defaultFacing = piece.color === 'w' ? Math.PI : 0;
      const ph = rig.phaseOffset;

      // Natural cartoon blinking every ~3.6s
      const blinkCycle = (t + ph * 1.43) % 3.6;
      const blinkScaleY =
        blinkCycle < 0.13
          ? 0.12 + 0.88 * Math.abs((blinkCycle - 0.065) / 0.065)
          : 1.0;
      for (let ei = 0; ei < rig.eyeGroups.length; ei++) {
        rig.eyeGroups[ei].scale.y = blinkScaleY;
      }

      let moveStretchY = 1.0;

      if (piece.animState === 'moving') {
        piece.animTime += dt;
        const rawP = Math.min(1, piece.animTime / piece.animDuration);
        const p = rawP < 0.5 ? 2 * rawP * rawP : 1 - Math.pow(-2 * rawP + 2, 2) / 2;

        // Position interpolation
        rig.root.position.lerpVectors(piece.startPos, piece.endPos, p);

        // Parabolic hop arc (higher for Knights!)
        const hopHeight = piece.isKnightJump
          ? Math.sin(rawP * Math.PI) * 1.42
          : Math.abs(Math.sin(rawP * Math.PI * (piece.type === 'p' ? 2 : 3))) * 0.28;
        rig.bodyPivot.position.y = hopHeight;

        // Anticipation crouch -> airborne stretch -> forward charge lean
        if (rawP < 0.12) {
          moveStretchY = 0.87;
          rig.bodyPivot.rotation.x = 0.1;
        } else {
          moveStretchY = 1 + Math.min(0.18, hopHeight * 0.14);
          rig.bodyPivot.rotation.x = piece.isKnightJump
            ? -0.22 * Math.sin(rawP * Math.PI * 2)
            : 0.12;
        }

        // Scale contact shadow down slightly during jump
        const shadowScale = Math.max(0.5, 1 - hopHeight * 0.3);
        rig.contactShadow.scale.setScalar(shadowScale);

        // Rotate smoothly toward movement vector
        const dx = piece.endPos.x - piece.startPos.x;
        const dz = piece.endPos.z - piece.startPos.z;
        if (Math.hypot(dx, dz) > 0.05) {
          const moveYaw = Math.atan2(dx, dz);
          rig.bodyPivot.rotation.y +=
            shortestAngleDiff(rig.bodyPivot.rotation.y, moveYaw) * Math.min(1, dt * 15);
        }

        // Stride / Gallop limb animation
        const strideFreq = piece.isKnightJump ? 14 : 22;
        const swing = Math.sin(piece.animTime * strideFreq) * 0.72;
        rig.leftLeg.rotation.x = swing;
        rig.rightLeg.rotation.x = -swing;
        rig.leftArm.rotation.x = -swing * 0.85;
        rig.leftArm.rotation.z = 0;

        // Windup & Attack swing near target if capturing!
        if (piece.pendingCaptureTarget && rawP > 0.42) {
          const swingP = (rawP - 0.42) / 0.58;
          if (swingP < 0.4) {
            // Raise weapon high (anticipation)
            rig.rightArm.rotation.x = -2.1 * (swingP / 0.4);
          } else {
            // Slash down!
            const strikeP = (swingP - 0.4) / 0.6;
            rig.rightArm.rotation.x = -2.1 + 2.5 * Math.sin(strikeP * Math.PI * 0.7);
          }
          rig.rightArm.rotation.z = 0;
        } else {
          rig.rightArm.rotation.x = swing * 0.85;
          rig.rightArm.rotation.z = 0;
        }

        if (rig.capeGroup) {
          rig.capeGroup.rotation.x = 0.32 + Math.sin(piece.animTime * 16) * 0.18;
        }
        if (rig.horseLegs && rig.horseHead) {
          const gallop = Math.sin(rawP * Math.PI * 2) * 0.62;
          rig.horseLegs[0].rotation.x = -gallop;
          rig.horseLegs[1].rotation.x = -gallop * 0.85;
          rig.horseLegs[2].rotation.x = gallop;
          rig.horseLegs[3].rotation.x = gallop * 0.85;
          rig.horseHead.rotation.x = -0.25 * Math.sin(rawP * Math.PI);
        }

        // Mid-stride footstep SFX
        const stepIdx = Math.floor(rawP * 3);
        if (stepIdx > piece.lastStepIndex && stepIdx < 3) {
          piece.lastStepIndex = stepIdx;
          soundEngine.playHop(piece.type, stepIdx);
        }

        // Trigger capture impact around p = 0.7
        if (piece.pendingCaptureTarget && !piece.captureTriggered && rawP >= 0.7) {
          piece.captureTriggered = true;
          const victim = piece.pendingCaptureTarget;
          victim.animState = 'captured';
          victim.animTime = 0;
          victim.animDuration = 0.55;
          this.dyingPieces.push(victim);
          this.particles.emitBurst(
            piece.endPos,
            victim.color === 'w'
              ? [0x38bdf8, 0xfbbf24, 0xffffff]
              : [0xf43f5e, 0xf97316, 0xfde047],
            28,
            4.5,
          );
          this.cameraShake = 0.16;
          soundEngine.playCapture(piece.type);
        }

        // Finish move
        if (rawP >= 1) {
          rig.root.position.copy(piece.endPos);
          rig.bodyPivot.position.y = 0;
          rig.bodyPivot.rotation.x = 0;
          rig.bodyPivot.rotation.z = 0;
          rig.contactShadow.scale.setScalar(1);
          rig.leftLeg.rotation.x = 0;
          rig.rightLeg.rotation.x = 0;
          rig.leftArm.rotation.x = 0;
          rig.rightArm.rotation.x = 0;
          rig.leftArm.rotation.z = 0;
          rig.rightArm.rotation.z = 0;
          if (rig.horseLegs) rig.horseLegs.forEach((hl) => (hl.rotation.x = 0));
          if (rig.horseHead) rig.horseHead.rotation.x = 0;

          piece.animState = 'idle';
          piece.squashScale = 0.78; // Expressive cartoon landing squash!
          piece.squashVel = 3.2;

          if (!piece.captureTriggered) {
            soundEngine.playPlace(piece.type);
          }

          if (piece.pendingPromotion) {
            const promotedType = piece.pendingPromotion;
            piece.pendingPromotion = undefined;
            this.piecesGroup.remove(piece.rig.root);
            const newRig = buildCartoonChessPiece(
              promotedType,
              piece.color,
              this.materials,
              this.textures.contactShadow,
              piece.rig.phaseOffset,
            );
            newRig.root.position.copy(piece.endPos);
            this.piecesGroup.add(newRig.root);
            piece.type = promotedType;
            piece.rig = newRig;
            piece.squashScale = 1.28;
            this.particles.emitBurst(
              piece.endPos,
              [0xfde047, 0x38bdf8, 0xffffff],
              32,
              4.8,
            );
            soundEngine.playPromotion();
          }
          piece.pendingCaptureTarget = undefined;
        }
      } else if (piece.animState === 'celebrating') {
        piece.animTime += dt;
        const bounce = Math.abs(Math.sin(piece.animTime * 6.5)) * 0.48;
        rig.bodyPivot.position.y = bounce;
        moveStretchY = 1 + Math.sin(piece.animTime * 13) * 0.08;
        rig.leftArm.rotation.x = -2.4 + Math.sin(piece.animTime * 10) * 0.35;
        rig.rightArm.rotation.x = -2.4 - Math.sin(piece.animTime * 10) * 0.35;
        rig.bodyPivot.rotation.y = defaultFacing + Math.sin(piece.animTime * 3) * 0.35;
      } else {
        // === LIVELY CARTOON PERSONALITIES (Selected / Check / Hovered / Role-Based Idle) ===
        const isSelected = this.selectedSquare === piece.square;
        const isInCheck = this.checkSquare === piece.square;
        const isHovered = this.hoveredSquare === piece.square && !this.isTitleMode;

        rig.bodyPivot.rotation.y +=
          shortestAngleDiff(rig.bodyPivot.rotation.y, defaultFacing) * Math.min(1, dt * 8);
        rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, 0, 8, dt);
        rig.bodyPivot.rotation.z = THREE.MathUtils.damp(rig.bodyPivot.rotation.z, 0, 8, dt);

        if (isSelected) {
          // Excited hero perk-up & weapon salute!
          const hop = Math.abs(Math.sin(t * 5.8));
          rig.bodyPivot.position.y = 0.14 + hop * 0.09;
          moveStretchY = 1 + hop * 0.06;
          rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -1.35 + Math.sin(t * 7) * 0.18, 12, dt);
          rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 0, 10, dt);
          rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.45, 10, dt);
          rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
          rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);
          rig.headGroup.rotation.y = Math.sin(t * 4.5) * 0.16;
          rig.headGroup.rotation.z = 0;
          if (rig.horseHead) rig.horseHead.rotation.x = -0.22 + Math.sin(t * 6) * 0.08;
        } else if (isInCheck) {
          // Nervous cartoon King alarm tremble!
          rig.bodyPivot.position.y = Math.abs(Math.sin(t * 14)) * 0.06;
          rig.leftArm.rotation.x = -1.7 + Math.sin(t * 14) * 0.35;
          rig.rightArm.rotation.x = -1.7 - Math.sin(t * 14) * 0.35;
          rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 0, 10, dt);
          rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
          rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);
          rig.headGroup.rotation.z = Math.sin(t * 16) * 0.12;
          rig.headGroup.rotation.y = Math.sin(t * 12) * 0.18;
        } else if (isHovered) {
          // Curious mini-hop & perk-up when mouse/finger hovers!
          const perk = Math.abs(Math.sin(t * 4.5)) * 0.055;
          rig.bodyPivot.position.y = 0.04 + perk;
          rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, -0.14, 10, dt);
          rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.7, 10, dt);
          rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 0, 10, dt);
          rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.25, 10, dt);
          rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
          rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);
        } else {
          rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, 0, 8, dt);

          // Periodic salute / action window (smooth 0..1 pulse every ~4.6s)
          const cycle = (t + ph * 1.9) % 4.6;
          const actionWave =
            cycle < 1.35 ? Math.sin((cycle / 1.35) * Math.PI) : 0;

          if (piece.type === 'p') {
            // PION (Prajurit): Energetic up-down march bounce + periodic spear & shield raise!
            const bounce = Math.abs(Math.sin(t * 3.4 + ph));
            rig.bodyPivot.position.y = bounce * 0.042 + actionWave * 0.035;
            moveStretchY = 0.97 + bounce * 0.055;
            rig.leftLeg.rotation.x = Math.sin(t * 3.4 + ph) * 0.14;
            rig.rightLeg.rotation.x = -Math.sin(t * 3.4 + ph) * 0.14;
            rig.rightArm.rotation.x = THREE.MathUtils.damp(
              rig.rightArm.rotation.x,
              -0.25 - actionWave * 1.25 + Math.sin(t * 3.4 + ph) * 0.14,
              10,
              dt,
            );
            rig.leftArm.rotation.x = THREE.MathUtils.damp(
              rig.leftArm.rotation.x,
              -0.18 - actionWave * 0.55 - Math.sin(t * 3.4 + ph) * 0.12,
              10,
              dt,
            );
            rig.headGroup.rotation.y = Math.sin(t * 1.5 + ph) * 0.1;
            rig.headGroup.rotation.z = Math.sin(t * 3.4 + ph) * 0.04;
          } else if (piece.type === 'r') {
            // BENTENG (Penjaga Kastil): Heavy guard bounce + shield thump & sword ready!
            const stomp = Math.abs(Math.sin(t * 2.2 + ph));
            rig.bodyPivot.position.y = stomp * 0.028;
            moveStretchY = 0.98 + stomp * 0.035;
            rig.leftArm.rotation.x = THREE.MathUtils.damp(
              rig.leftArm.rotation.x,
              -0.3 - actionWave * 0.65,
              9,
              dt,
            );
            rig.rightArm.rotation.x = THREE.MathUtils.damp(
              rig.rightArm.rotation.x,
              -0.2 - actionWave * 0.95,
              9,
              dt,
            );
            rig.headGroup.rotation.y = Math.sin(t * 1.1 + ph) * 0.12;
            rig.headGroup.rotation.z = 0;
          } else if (piece.type === 'b') {
            // MENTERI (Penyihir Kerajaan): Mystical sway & spell-weaving crystal staff!
            const floatBob = Math.sin(t * 2.6 + ph) * 0.5 + 0.5;
            rig.bodyPivot.position.y = floatBob * 0.038;
            rig.bodyPivot.rotation.z = Math.sin(t * 1.6 + ph) * 0.035;
            rig.rightArm.rotation.x = THREE.MathUtils.damp(
              rig.rightArm.rotation.x,
              -0.45 - actionWave * 0.8 + Math.sin(t * 2.8 + ph) * 0.16,
              8,
              dt,
            );
            rig.rightArm.rotation.z = THREE.MathUtils.damp(
              rig.rightArm.rotation.z,
              actionWave * 0.25 * Math.cos(t * 5),
              8,
              dt,
            );
            rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.15, 8, dt);
            rig.headGroup.rotation.y = Math.sin(t * 1.3 + ph) * 0.11;
            rig.headGroup.rotation.z = Math.cos(t * 1.8 + ph) * 0.05;
          } else if (piece.type === 'q') {
            // RATU (Queen): Graceful royal sway & magic star-wand wave!
            const grace = Math.sin(t * 2.4 + ph) * 0.5 + 0.5;
            rig.bodyPivot.position.y = grace * 0.034;
            rig.bodyPivot.rotation.z = Math.sin(t * 1.4 + ph) * 0.04;
            rig.rightArm.rotation.x = THREE.MathUtils.damp(
              rig.rightArm.rotation.x,
              -0.38 - actionWave * 0.9 + Math.sin(t * 2.4 + ph) * 0.12,
              9,
              dt,
            );
            rig.rightArm.rotation.z = THREE.MathUtils.damp(
              rig.rightArm.rotation.z,
              -0.12 - actionWave * 0.28,
              9,
              dt,
            );
            rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.12, 8, dt);
            rig.headGroup.rotation.y = Math.sin(t * 1.2 + ph) * 0.12;
            rig.headGroup.rotation.z = Math.sin(t * 1.4 + ph) * 0.05;
          } else if (piece.type === 'k') {
            // RAJA (King): Noble royal breathing + commanding scepter lift!
            const regal = Math.sin(t * 2.0 + ph) * 0.5 + 0.5;
            rig.bodyPivot.position.y = regal * 0.03;
            moveStretchY = 0.985 + regal * 0.025;
            rig.rightArm.rotation.x = THREE.MathUtils.damp(
              rig.rightArm.rotation.x,
              -0.25 - actionWave * 0.95,
              8,
              dt,
            );
            rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.1, 8, dt);
            rig.headGroup.rotation.y = Math.sin(t * 0.9 + ph) * 0.09;
            rig.headGroup.rotation.z = 0;
          } else if (piece.type === 'n') {
            // KUDA (Ksatria Berkuda): Playful warhorse head nod, front hoof pawing & lance salute!
            const trot = Math.abs(Math.sin(t * 2.8 + ph));
            rig.bodyPivot.position.y = trot * 0.034;
            if (rig.horseHead) {
              rig.horseHead.rotation.x = Math.sin(t * 2.8 + ph) * 0.12 - actionWave * 0.18;
            }
            if (rig.horseLegs) {
              rig.horseLegs[0].rotation.x = -actionWave * 0.55 * Math.abs(Math.sin(t * 6));
              rig.horseLegs[1].rotation.x = -actionWave * 0.25;
              rig.horseLegs[2].rotation.x = 0;
              rig.horseLegs[3].rotation.x = 0;
            }
            rig.rightArm.rotation.x = THREE.MathUtils.damp(
              rig.rightArm.rotation.x,
              -0.25 - actionWave * 0.85,
              9,
              dt,
            );
            rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.2, 8, dt);
            rig.headGroup.rotation.y = Math.sin(t * 1.4 + ph) * 0.1;
          }

          if (rig.capeGroup) {
            rig.capeGroup.rotation.x = 0.06 + Math.sin(t * 2.4 + ph) * 0.055;
          }
        }
      }

      // Squash & stretch spring recovery combined with dynamic move/idle stretch
      if (Math.abs(piece.squashScale - 1) > 0.002 || Math.abs(piece.squashVel) > 0.01) {
        const force = -180 * (piece.squashScale - 1) - 16 * piece.squashVel;
        piece.squashVel += force * dt;
        piece.squashScale += piece.squashVel * dt;
      } else {
        piece.squashScale = 1;
      }
      const sy = THREE.MathUtils.clamp(piece.squashScale * moveStretchY, 0.7, 1.35);
      const sxz = 1 / Math.sqrt(sy);
      rig.bodyPivot.scale.set(sxz, sy, sxz);
    }

    // Animate dying/captured pieces flying up & spinning away ("Poof!")
    for (let i = this.dyingPieces.length - 1; i >= 0; i--) {
      const dp = this.dyingPieces[i];
      dp.animTime += dt;
      const p = Math.min(1, dp.animTime / dp.animDuration);
      dp.rig.root.position.y = Math.sin(p * Math.PI) * 2.1 + p * 0.8;
      dp.rig.root.rotation.y += dt * 14;
      dp.rig.root.rotation.z += dt * 7;
      const sc = Math.max(0.01, 1 - p * p);
      dp.rig.root.scale.setScalar(sc);

      if (p >= 1) {
        this.piecesGroup.remove(dp.rig.root);
        this.dyingPieces.splice(i, 1);
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.unbindEvents();
    this.controls.dispose();
    this.arena.dispose();
    this.particles.dispose();
    this.textures.dispose();
    this.materials.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

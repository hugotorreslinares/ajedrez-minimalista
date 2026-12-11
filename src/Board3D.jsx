import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { capturedPiece } from './engine.js';

function makePiece(type, color, mats, geos) {
  const mat = color === 'w' ? mats.white : mats.black;
  const contrast = color === 'w' ? mats.black : mats.white;
  const group = new THREE.Group();
  const add = (geo, x, y, z, material) => {
    const mesh = new THREE.Mesh(geo, material || mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  };
  add(geos.base, 0, 0.06, 0);
  if (type === 'p') {
    add(geos.pawnBody, 0, 0.3, 0);
    add(geos.collar, 0, 0.5, 0);
    add(geos.pawnHead, 0, 0.7, 0);
  } else if (type === 'r') {
    add(geos.rookBody, 0, 0.46, 0);
  } else if (type === 'n') {
    const head = add(geos.knight, 0, 0.12, 0);
    head.rotation.y = color === 'w' ? Math.PI / 2 : -Math.PI / 2;
    const eye = new THREE.Mesh(geos.eye, contrast);
    eye.position.set(color === 'w' ? 0.14 : -0.14, 0.58, 0.1);
    group.add(eye);
  } else if (type === 'b') {
    add(geos.bishopBody, 0, 0.36, 0);
    const bulb = add(geos.bishopBulb, 0, 0.72, 0);
    bulb.scale.set(1, 1.35, 1);
    add(geos.tip, 0, 1.06, 0);
    const slit = new THREE.Mesh(geos.slit, contrast);
    slit.position.set(0, 0.72, color === 'w' ? -0.2 : 0.2);
    slit.rotation.z = 0.7;
    group.add(slit);
  } else if (type === 'q') {
    add(geos.queenBody, 0, 0.38, 0);
    add(geos.queenCrown, 0, 0.74, 0);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const x = Math.cos(a) * 0.22;
      const z = Math.sin(a) * 0.22;
      add(geos.spike, x, 0.95, z);
      add(geos.tipSmall, x, 1.08, z);
    }
    const jewel = new THREE.Mesh(geos.eye, contrast);
    jewel.position.set(0, 0.6, color === 'w' ? -0.2 : 0.2);
    group.add(jewel);
  } else {
    add(geos.kingBody, 0, 0.4, 0);
    add(geos.kingCrown, 0, 0.76, 0);
    add(geos.crossV, 0, 1.14, 0);
    add(geos.crossH, 0, 1.16, 0);
  }
  return group;
}

function createGeometries() {
  const knightShape = new THREE.Shape();
  knightShape.moveTo(-0.24, 0);
  knightShape.lineTo(-0.2, 0.34);
  knightShape.lineTo(-0.05, 0.52);
  knightShape.lineTo(0.02, 0.68);
  knightShape.lineTo(0.1, 0.6);
  knightShape.lineTo(0.22, 0.38);
  knightShape.lineTo(0.3, 0.3);
  knightShape.lineTo(0.18, 0.22);
  knightShape.lineTo(0.05, 0.3);
  knightShape.lineTo(0.08, 0.12);
  knightShape.lineTo(0.16, 0);
  knightShape.closePath();
  const knightGeo = new THREE.ExtrudeGeometry(knightShape, {
    depth: 0.26, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1, steps: 1,
  });
  knightGeo.translate(0, 0, -0.13);
  const rookShape = new THREE.Shape();
  rookShape.moveTo(-0.28, 0);
  rookShape.lineTo(-0.28, 0.2);
  rookShape.lineTo(-0.16, 0.2);
  rookShape.lineTo(-0.16, 0.08);
  rookShape.lineTo(-0.07, 0.08);
  rookShape.lineTo(-0.07, 0.2);
  rookShape.lineTo(0.07, 0.2);
  rookShape.lineTo(0.07, 0.08);
  rookShape.lineTo(0.16, 0.08);
  rookShape.lineTo(0.16, 0.2);
  rookShape.lineTo(0.28, 0.2);
  rookShape.lineTo(0.28, 0);
  rookShape.lineTo(0.2, -0.28);
  rookShape.lineTo(-0.2, -0.28);
  rookShape.closePath();
  const rookGeo = new THREE.ExtrudeGeometry(rookShape, { depth: 0.56, bevelEnabled: false });
  rookGeo.translate(0, 0, -0.28);
  return {
    base: new THREE.CylinderGeometry(0.27, 0.34, 0.12, 24),
    pawnBody: new THREE.CylinderGeometry(0.14, 0.23, 0.34, 20),
    collar: new THREE.CylinderGeometry(0.2, 0.2, 0.09, 20),
    pawnHead: new THREE.SphereGeometry(0.17, 20, 16),
    rookBody: rookGeo,
    knight: knightGeo,
    eye: new THREE.SphereGeometry(0.035, 10, 8),
    bishopBody: new THREE.CylinderGeometry(0.17, 0.28, 0.45, 20),
    bishopBulb: new THREE.SphereGeometry(0.24, 20, 16),
    tip: new THREE.SphereGeometry(0.07, 12, 10),
    tipSmall: new THREE.SphereGeometry(0.055, 10, 8),
    slit: new THREE.BoxGeometry(0.05, 0.24, 0.05),
    queenBody: new THREE.CylinderGeometry(0.19, 0.3, 0.5, 20),
    queenCrown: new THREE.CylinderGeometry(0.3, 0.21, 0.24, 20),
    spike: new THREE.ConeGeometry(0.06, 0.2, 10),
    kingBody: new THREE.CylinderGeometry(0.2, 0.31, 0.52, 20),
    kingCrown: new THREE.CylinderGeometry(0.26, 0.19, 0.2, 20),
    crossV: new THREE.BoxGeometry(0.09, 0.3, 0.09),
    crossH: new THREE.BoxGeometry(0.24, 0.09, 0.09),
    dot: new THREE.CylinderGeometry(0.11, 0.11, 0.03, 20),
    ring: new THREE.TorusGeometry(0.35, 0.035, 10, 32),
  };
}

export default function Board3D({ game, flipped, selected, legalMoves, checkSquare, showCoords, lastMove, hintMove, onSquare }) {
  const containerRef = useRef(null);
  const sceneRef = useRef(null);
  const propsRef = useRef({});
  propsRef.current = { game, flipped, selected, legalMoves, checkSquare, showCoords, lastMove, hintMove, onSquare };
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch (e) {
      setWebglFailed(true);
      return undefined;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#eceae4');
    const initialFlipped = propsRef.current.flipped;
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 9.6, initialFlipped ? -9.6 : 9.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0.2);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 5;
    controls.maxDistance = 20;
    controls.maxPolarAngle = 1.35;

    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a86, 0.9));
    const sun = new THREE.DirectionalLight(0xffffff, 2.0);
    sun.position.set(6, 12, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -7;
    sun.shadow.camera.right = 7;
    sun.shadow.camera.top = 7;
    sun.shadow.camera.bottom = -7;
    scene.add(sun);

    const geos = createGeometries();
    const mats = {
      white: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45, metalness: 0.05 }),
      black: new THREE.MeshStandardMaterial({ color: '#171717', roughness: 0.5, metalness: 0.05 }),
      frame: new THREE.MeshStandardMaterial({ color: '#3a3a36', roughness: 0.8 }),
      dot: new THREE.MeshStandardMaterial({ color: '#111111', roughness: 0.6 }),
      ring: new THREE.MeshStandardMaterial({ color: '#8a0000', roughness: 0.5 }),
      hint: new THREE.MeshStandardMaterial({ color: '#137333', roughness: 0.5, emissive: '#137333', emissiveIntensity: 0.35 }),
    };

    const boardGroup = new THREE.Group();
    scene.add(boardGroup);
    const frameGeo = new THREE.BoxGeometry(9.3, 0.45, 9.3);
    const frame = new THREE.Mesh(frameGeo, mats.frame);
    frame.position.y = -0.14;
    frame.receiveShadow = true;
    boardGroup.add(frame);

    const sqMats = [];
    const sqMeshes = [];
    const sqGeo = new THREE.BoxGeometry(0.98, 0.18, 0.98);
    for (let r = 0; r < 8; r++) {
      sqMats.push([]);
      for (let c = 0; c < 8; c++) {
        const isLight = (r + c) % 2 === 0;
        const mat = new THREE.MeshStandardMaterial({ color: isLight ? '#f2f2ee' : '#9a9a94', roughness: 0.75 });
        sqMats[r].push(mat);
        const sq = new THREE.Mesh(sqGeo, mat);
        sq.position.set(c - 3.5, 0, r - 3.5);
        sq.receiveShadow = true;
        sq.userData.square = { r, c };
        boardGroup.add(sq);
        sqMeshes.push(sq);
      }
    }

    const piecesGroup = new THREE.Group();
    scene.add(piecesGroup);
    const highlightsGroup = new THREE.Group();
    scene.add(highlightsGroup);

    function makeLabel(text) {
      const cnv = document.createElement('canvas');
      cnv.width = 128;
      cnv.height = 128;
      const cx = cnv.getContext('2d');
      cx.font = '700 72px system-ui, sans-serif';
      cx.textAlign = 'center';
      cx.textBaseline = 'middle';
      cx.fillStyle = '#111111';
      cx.fillText(text, 64, 68);
      const tex = new THREE.CanvasTexture(cnv);
      tex.anisotropy = 4;
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      spr.scale.set(0.55, 0.55, 1);
      return spr;
    }
    const coordsGroup = new THREE.Group();
    for (let c = 0; c < 8; c++) {
      const letter = 'abcdefgh'[c];
      const near = makeLabel(letter);
      near.position.set(c - 3.5, 0.08, 4.4);
      coordsGroup.add(near);
      const far = makeLabel(letter);
      far.position.set(c - 3.5, 0.08, -4.4);
      coordsGroup.add(far);
    }
    for (let r = 0; r < 8; r++) {
      const num = String(8 - r);
      const left = makeLabel(num);
      left.position.set(-4.4, 0.08, r - 3.5);
      coordsGroup.add(left);
      const right = makeLabel(num);
      right.position.set(4.4, 0.08, r - 3.5);
      coordsGroup.add(right);
    }
    coordsGroup.visible = !!propsRef.current.showCoords;
    scene.add(coordsGroup);

    function rebuild() {
      const p = propsRef.current;
      const anims = [];
      const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      while (piecesGroup.children.length) piecesGroup.remove(piecesGroup.children[0]);
      while (highlightsGroup.children.length) highlightsGroup.remove(highlightsGroup.children[0]);
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const mat = sqMats[r][c];
          mat.emissive.set('#000000');
          mat.emissiveIntensity = 1;
        }
      }
      if (p.lastMove) {
        const fromMat = sqMats[p.lastMove.from.r][p.lastMove.from.c];
        fromMat.emissive.set('#555555');
        fromMat.emissiveIntensity = 0.35;
        const toMat = sqMats[p.lastMove.to.r][p.lastMove.to.c];
        toMat.emissive.set('#555555');
        toMat.emissiveIntensity = 0.5;
      }
      if (p.hintMove) {
        const hintFromMat = sqMats[p.hintMove.from.r][p.hintMove.from.c];
        hintFromMat.emissive.set('#137333');
        hintFromMat.emissiveIntensity = 0.55;
      }
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const piece = p.game.board[r][c];
          if (!piece) continue;
          const mesh = makePiece(piece.type, piece.color, mats, geos);
          mesh.position.set(c - 3.5, 0.09, r - 3.5);
          mesh.traverse((o) => { o.userData.square = { r, c }; });
          if (!reduceMotion && p.lastMove) {
            let glideFrom = null;
            if (r === p.lastMove.to.r && c === p.lastMove.to.c) {
              glideFrom = p.lastMove.from;
            } else if (piece.type === 'r' && Math.abs(p.lastMove.to.c - p.lastMove.from.c) === 2) {
              const kingside = p.lastMove.to.c > p.lastMove.from.c;
              if (c === (kingside ? 5 : 3)) glideFrom = { r: p.lastMove.to.r, c: kingside ? 7 : 0 };
            }
            if (glideFrom) {
              const fromPos = new THREE.Vector3(glideFrom.c - 3.5, 0.09, glideFrom.r - 3.5);
              const toPos = mesh.position.clone();
              mesh.position.copy(fromPos);
              anims.push({ mesh, fromPos, toPos, start: performance.now() });
            }
          }
          piecesGroup.add(mesh);
        }
      }
      if (p.selected) {
        const mat = sqMats[p.selected.r][p.selected.c];
        mat.emissive.set('#8a6d1a');
        mat.emissiveIntensity = 0.55;
      }
      if (p.checkSquare) {
        const mat = sqMats[p.checkSquare.r][p.checkSquare.c];
        mat.emissive.set('#8a0000');
        mat.emissiveIntensity = 0.65;
      }
      if (p.hintMove) {
        const hintMarker = new THREE.Mesh(geos.dot, mats.hint);
        hintMarker.scale.set(1.5, 1.5, 1.5);
        hintMarker.position.set(p.hintMove.to.c - 3.5, 0.14, p.hintMove.to.r - 3.5);
        highlightsGroup.add(hintMarker);
      }
      (p.legalMoves || []).forEach((m) => {
        const isCapture = !!capturedPiece(p.game, m);
        const marker = new THREE.Mesh(isCapture ? geos.ring : geos.dot, isCapture ? mats.ring : mats.dot);
        if (isCapture) marker.rotation.x = -Math.PI / 2;
        marker.position.set(m.to.c - 3.5, 0.12, m.to.r - 3.5);
        highlightsGroup.add(marker);
      });
      if (sceneRef.current) sceneRef.current.animations = anims;
    }
    rebuild();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let downT = 0;
    function pickSquare(event) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([piecesGroup, boardGroup], true);
      for (const hit of hits) {
        let obj = hit.object;
        while (obj && !obj.userData.square) obj = obj.parent;
        if (obj) return obj.userData.square;
      }
      return null;
    }
    function onDown(event) { downX = event.clientX; downY = event.clientY; downT = Date.now(); }
    function onUp(event) {
      const moved = Math.hypot(event.clientX - downX, event.clientY - downY);
      if (moved > 6 || Date.now() - downT > 450) return;
      const sq = pickSquare(event);
      if (sq) propsRef.current.onSquare(sq.r, sq.c);
    }
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    function resize() {
      const w = container.clientWidth || 300;
      const h = container.clientHeight || 300;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    let raf = 0;
    function loop() {
      raf = requestAnimationFrame(loop);
      const animsNow = sceneRef.current && sceneRef.current.animations;
      if (animsNow && animsNow.length) {
        const nowT = performance.now();
        for (let i = animsNow.length - 1; i >= 0; i--) {
          const a = animsNow[i];
          const t = Math.min(1, (nowT - a.start) / 220);
          const e = t * t * (3 - 2 * t);
          a.mesh.position.lerpVectors(a.fromPos, a.toPos, e);
          if (t >= 1) animsNow.splice(i, 1);
        }
      }
      controls.update();
      renderer.render(scene, camera);
    }
    loop();

    sceneRef.current = { rebuild, controls, camera, coordsGroup, animations: [] };
    coordsGroup.visible = !!propsRef.current.showCoords;

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      controls.dispose();
      scene.traverse((obj) => {
        if ((obj.isMesh || obj.isSprite) && obj.material) {
          const list = Array.isArray(obj.material) ? obj.material : [obj.material];
          list.forEach((m) => m.dispose());
        }
      });
      Object.values(geos).forEach((g) => g.dispose());
      frameGeo.dispose();
      sqGeo.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (sceneRef.current) sceneRef.current.rebuild();
  }, [game, flipped, selected, legalMoves, checkSquare, lastMove, hintMove]);

  useEffect(() => {
    if (sceneRef.current) sceneRef.current.coordsGroup.visible = !!showCoords;
  }, [showCoords]);

  const prevFlippedRef = useRef(flipped);
  useEffect(() => {
    if (prevFlippedRef.current === flipped) return;
    prevFlippedRef.current = flipped;
    const s = sceneRef.current;
    if (!s) return;
    const offset = s.camera.position.clone().sub(s.controls.target);
    const rotated = offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
    s.camera.position.copy(s.controls.target).add(rotated);
    s.controls.update();
  }, [flipped]);

  if (webglFailed) return <div className="board3d-wrap board3d-loading">WebGL no disponible en este navegador. Cambia a Minimalista.</div>;
  return <div ref={containerRef} className="board3d-wrap" aria-label="Tablero 3D: arrastra para girar la vista" />;
}
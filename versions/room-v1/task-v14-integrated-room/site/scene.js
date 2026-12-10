import {createTapeTV} from './tape-tv.js';
import {createRecordInteraction} from './record-interaction.js';
import * as T from "three";
import {createV32PracticalEffects} from "./v32-practical-effects.js";
import {createSavedCardMeshes} from './saved-card-meshes-v32.js';
import {encodeTreePosition,decodeTreePosition,locateVisibleBranch} from './card-anchors-v32.js';
import {composeIntegratedView} from './portrait-cameras.js';
import {loadIntegrated,integratedBoxes,stationShot,tagged,exteriorSnow,patchIntegratedFrost} from './integrated-room.js';
import { createHangingSystem } from './hanging-system.js';
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { SWITCH_MS, closeShot, corners, exteriorEye, framedShot, labels, objectView, overviewEye,
  overviewRoute, subjects, vector, vertexPoints } from "./room-views.js";

const view = document.querySelector("#view");
const room = document.querySelector("#room");
const glass = document.querySelector("#glass");
const status = document.querySelector("#status");
const announcement = document.querySelector("#announcement");
const keyboardViews = document.querySelector("#keyboard-views");
const returnButton = document.querySelector("#overview");
const query = new URLSearchParams(location.search);
const clear = query.has("clear");
const qa = query.has("qa");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = T.MathUtils.clamp;
const lerp = T.MathUtils.lerp;
const nameOf = (object) => {
  for (let node = object; node; node = node.parent) {
    if (node.userData.name) return node.userData.name;
  }
  return object.name;
};

async function start() {
  const response = await fetch("./assets/anchors.json");
  if (!response.ok) throw new Error(`anchors.json HTTP ${response.status}`);
  const baseline = await response.json();
  const draco = new DRACOLoader().setDecoderPath("./vendor/draco/").setDecoderConfig({ type: "wasm" });
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const integrated = !query.has('baseline') && await loadIntegrated(loader);
  const contract = integrated?.contract ?? baseline;
  const anchors = contract.anchorsAndCameras;
  const aperture = contract.windowApertureBlender;
  if(integrated)patchIntegratedFrost(integrated.scene,aperture);
  const groups = integrated ? [integrated.scene] : await Promise.all(contract.stageBGroups.map(async (file) => {
    const { scene } = await loader.loadAsync(`./assets/${file}`);
    scene.name = file;
    return scene;
  }));
  draco.dispose();
  const scene = new T.Scene();
  scene.background = new T.Color(0x101924);
  scene.add(...groups, new T.HemisphereLight(0xf4e5d8,0x716050,integrated?.33:.45));
  if(integrated) for(const l of contract.lights??[]){
    if(l.type!=='point')continue;
    const light=new T.PointLight(new T.Color(...l.color),l.energy*.56,l.range??2.4,2);
    light.name=l.name;light.position.fromArray(l.position);scene.add(light);
  }
  scene.updateMatrixWorld(true);
  const meshes = [];
  scene.traverse((object) => {
    if (object.isMesh) {
      object.geometry.computeBoundingBox();
      meshes.push(object);
    }
  });
  const blocking = mesh => nameOf(mesh) !== 'Window.OuterGlass' && !tagged(mesh,'nonBlocking');
  const collisionMeshes = meshes.filter(blocking);
  const colliderBounds=integrated ? new Map(collisionMeshes.map(m=>[m,m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)])):null;
  const boxes = integrated ? integratedBoxes(meshes,anchors) : subjects(groups);
  // The desk atlas is unlit. A localized overlay adds a warm pool without modifying the bake.
  const deskPool = new T.Mesh(new T.PlaneGeometry(.91, .41), new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `varying vec2 point;
      void main() { point = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 point;
      void main() {
        float glow = 1.0 - smoothstep(0.10, 0.49, length(point - vec2(0.5)));
        gl_FragColor = vec4(0.92, 0.60, 0.31, 0.29 * glow);
      }`,
  }));
  deskPool.position.set(-1.095, .7608, -2.047);
  deskPool.rotation.x = -Math.PI / 2;
  deskPool.visible = false;
  scene.add(deskPool);
  const snow=integrated&&exteriorSnow();if(snow)scene.add(snow.points);
  const practical=integrated&&createV32PracticalEffects(integrated.scene,{reducedMotion:()=>reduced.matches});practical?.update?.(0);
  const treeMeshes = meshes.filter(mesh=>integrated?tagged(mesh,'pickRole')==='tree':nameOf(mesh).startsWith('Tree.'));
  const treeCenter = integrated ? vector(contract.treeCenterThree ?? boxes.tree.getCenter(new T.Vector3()).toArray()) : vector([.59,0,-1.18]);
  const treeFace = integrated ? boxes.tree.max.z - .07 : -.77;
  const treeBase = integrated ? boxes.tree.min.y + (boxes.tree.max.y - boxes.tree.min.y)*.15 : .65;
  const treeSpan = integrated ? (boxes.tree.max.y - boxes.tree.min.y)*.72 : 1.5;
  const treeWidth = integrated ? (boxes.tree.max.x - boxes.tree.min.x)*.72 : .95;
  const branchWidth = y => treeWidth * (1-y*.68);
  const treePoints = integrated ? treeMeshes.flatMap(m=>{
    const v=m.geometry.getAttribute('position'),step=Math.max(1,Math.ceil(v.count/Math.max(64,10000/treeMeshes.length))),out=[];
    for(let i=0;i<v.count;i+=step)out.push(new T.Vector3().fromBufferAttribute(v,i).applyMatrix4(m.matrixWorld));return out;
  }) : vertexPoints(treeMeshes);
  const camera = new T.PerspectiveCamera(48, 1, .045, 45);
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance",
    preserveDrawingBuffer: qa });
  renderer.domElement.id = "scene";
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.AgXToneMapping;
  renderer.toneMappingExposure = 2 ** -.37;
  view.append(renderer.domElement);
  renderer.domElement.addEventListener("webglcontextlost", () => {
    status.hidden = false;
    status.textContent = "3D 场景已暂停，刷新页面可重新打开。";
  });

  const ray = new T.Raycaster();
  const savedRoute = contract.routeThreePolyline.map(vector);
  const orientation = new T.Object3D();
  const shots = new Map();
  let current = "outside";
  let transition = null;
  let frameId = 0;
  let activePointer = null;
  let yaw=0, pitch=0;
  function looked(pose){return {...pose,quaternion:pose.quaternion.clone().multiply(new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,0,'YXZ')))};}
  let entryStartedAt = null;
  let selectedPortal = null;
  let lastCrossing = null;
  let entryPath = null;
  let closePath = null;
  let entryProgress = null, portalDiagnostics=null;

  function fixedShot(id) {
    const aspect = view.clientWidth / view.clientHeight;
    if (id === "outside") {
      const eye = integrated ? new T.Vector3(treeCenter.x,1.55,-aperture.glassY-1.07) : vector(exteriorEye);
      return framedShot(eye, eye.clone().add(vector([0, 0, 1])), aspect, treePoints, [.93, .945]);
    }
    const eye = vector(overviewEye);
    const props = Object.entries(boxes).filter(([name]) => name !== "tree" && (aspect > 1 || name !== "hearth"));
    const points = treePoints.concat(props.flatMap(([, box]) => corners(box)));
    return framedShot(eye, eye.clone().add(vector([0, -.035, -1])), aspect, points, [.93, .94]);
  }

  function shot(id) {
    if (!shots.has(id)) {
      const aspect=view.clientWidth/view.clientHeight;
      const giftPose=integrated&&id==='gifts'?(()=>{const g=boxes.gifts.getCenter(new T.Vector3());return framedShot(g.clone().add(new T.Vector3(.05,.22,.82)),g,aspect,corners(boxes.gifts),[.87,.88]);})():null;
      shots.set(id,(integrated && composeIntegratedView(id,contract,aspect,boxes,treePoints)) || giftPose || (integrated && stationShot(id,contract,aspect,boxes,treePoints)) ||
        (id==='outside'||id==='overview'?fixedShot(id):closeShot(id,aspect,boxes,treePoints)));
    }
    return shots.get(id);
  }

  function apply(pose) {
    deskPool.visible = pose.deskPool === true;
    camera.position.copy(pose.position);
    camera.quaternion.copy(pose.quaternion);
    camera.fov = pose.fov;
    const w = view.clientWidth, h = view.clientHeight;
    camera.setViewOffset(w, h, pose.shift * w, pose.rise * h, w, h);
    camera.updateMatrixWorld(true);
    renderer.render(scene, camera);
    window.v1Scene?.paint();
  }

  function screen(point) {
    const p = point.clone().project(camera);
    return [(p.x + 1) / 2, (1 - p.y) / 2];
  }

  function fitGlass() {
    const points = aperture.x.flatMap((x) => aperture.z.map((y) => screen(new T.Vector3(x, y, -aperture.glassY))));
    const extent = [0, 1].map((axis) => [
      clamp(Math.min(...points.map((p) => p[axis])), 0, 1),
      clamp(Math.max(...points.map((p) => p[axis])), 0, 1),
    ]);
    const [[left, right], [top, bottom]] = extent;
    Object.assign(glass.style, { left: `${left * 100}%`, top: `${top * 100}%`,
      width: `${(right - left) * 100}%`, height: `${(bottom - top) * 100}%` });
    dispatchEvent(new Event("treeframe"));
  }

  function renderResting() {
    apply(looked(shot(current)));
    if (current === "outside" && !clear) fitGlass();
  }

  function syncControls() {
    const ready = current !== "outside" && !transition;
    keyboardViews.inert = !ready;
    returnButton.hidden = current === "outside" || current === "overview";
    returnButton.disabled = !ready;
    for (const button of keyboardViews.children) {
      button.setAttribute("aria-pressed", String(button.dataset.view === current));
    }
  }

  function settle(id) {
    transition = null;
    current = id; yaw=0; pitch=0;
    if (id !== "outside") room.inert = false;
    syncControls();
    renderResting();
    announcement.textContent = labels[id] ?? (id === "overview" ? "室内全景" : "");
    dispatchEvent(new CustomEvent('roomview', { detail: id }));
  }

  function hitsAt(x, y) {
    const bounds = renderer.domElement.getBoundingClientRect();
    ray.near = .045;
    ray.far = camera.far;
    ray.setFromCamera(new T.Vector2(2 * (x - bounds.left) / bounds.width - 1,
      1 - 2 * (y - bounds.top) / bounds.height), camera);
    return ray.intersectObjects(meshes, false);
  }

  function hitsAlong(origin, direction, length, list = collisionMeshes) {
    ray.near = 0;
    ray.far = length;
    ray.set(origin, direction);
    return ray.intersectObjects(list, false);
  }

  function clearance(points, half = .10, firstOnly=false) {
    const collisions = [];
    let probes = 0;
    for (let i = 0; i < points.length - 1; i++) {
      const delta = points[i + 1].clone().sub(points[i]);
      const length = delta.length();
      if (length < .0001) continue;
      const direction = delta.divideScalar(length);
      const extent=colliderBounds?new T.Box3().setFromPoints([points[i],points[i+1]]).expandByScalar(half+.01):null;
      const candidates=extent?collisionMeshes.filter(o=>colliderBounds.get(o).intersectsBox(extent)):collisionMeshes;
      for (const x of [-half, 0, half]) {
        for (const y of [-half, 0, half]) {
          for (const z of [-half, 0, half]) {
            probes++;
            const start = points[i].clone().add(new T.Vector3(x, y, z));
            const [hit] = hitsAlong(start, direction, length,candidates);
            if(hit){collisions.push({segment:i,offset:[x,y,z],object:nameOf(hit.object)});if(firstOnly)return {probes,collisions};}
          }
        }
      }
    }
    return { probes, collisions };
  }

  function worldBounds(points) {
    const bounds = [Infinity, Infinity, -Infinity, -Infinity];
    const point = new T.Vector3();
    for (const vertex of points) {
      point.copy(vertex).project(camera);
      const u = (point.x + 1) / 2, v = (1 - point.y) / 2;
      bounds[0] = Math.min(bounds[0], u); bounds[1] = Math.min(bounds[1], v);
      bounds[2] = Math.max(bounds[2], u); bounds[3] = Math.max(bounds[3], v);
    }
    return bounds;
  }

  function pathLengths(points) {
    const lengths = [0];
    for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + points[i].distanceTo(points[i - 1]));
    return lengths;
  }

  function atPath(points, distances, fraction) {
    const d = distances.at(-1) * clamp(fraction, 0, 1);
    const next = distances.findIndex((value) => value > d);
    const index = next === -1 ? points.length - 2 : next - 1;
    const t = distances[index + 1]===distances[index] ? 0 : (d - distances[index]) / (distances[index + 1] - distances[index]);
    return { index, t, position: new T.Vector3().lerpVectors(points[index], points[index + 1], t) };
  }

  function approach(portal) {
    return [shot("outside").position, new T.Vector3(portal.x, portal.y, -2.93),
      portal, new T.Vector3(portal.x, portal.y, -2.12), ...savedRoute.slice(4, -1), shot("overview").position];
  }

  function pickPortal(cleared) {
    const rect = glass.getBoundingClientRect();
    const [left, right] = aperture.x;
    const [bottom, top] = aperture.z;
    const xs = [left, ...(aperture.mullionOffsets_m ?? Array(5).fill(0)).map((offset, i) => left + (right - left) * (i + 1) / 6 + offset), right];
    const ys = [bottom, ...(aperture.transomOffsets_m ?? Array(3).fill(0)).map((offset, i) => bottom + (top - bottom) * (i + 1) / 4 + offset), top];
    const candidates = [];
    for (let x = -2.05; x <= 1.63; x += .067) {
      if (xs.some((edge) => Math.abs(x - edge) < .126)) continue;
      for (let y = 1.00; y <= 2.55; y += .067) {
        if (ys.some((edge) => Math.abs(y - edge) < .120)) continue;
        const point = new T.Vector3(x, y, -aperture.glassY);
        const uv = screen(point);
        if (uv.some((v) => v < .04 || v > .96)) continue;
        if (cleared && ![[-.037, 0], [.037, 0], [0, 0], [0, -.037], [0, .037]].every(([dx, dy]) => {
          const p = screen(point.clone().add(new T.Vector3(dx, dy, 0)));
          return cleared((p[0] * view.clientWidth - rect.left) / rect.width,
            (p[1] * view.clientHeight - rect.top) / rect.height);
        })) continue;
        candidates.push({ point, uv, score: Math.abs(x - .55) + .65 * Math.abs(y - 1.46) });
      }
    }
    candidates.sort((a, b) => a.score - b.score);
    if(integrated)portalDiagnostics={count:candidates.length,failures:{}};
    for (const candidate of candidates) {
      const points = approach(candidate.point);
      const result = clearance(points,integrated ? .046 : .10,!!integrated);
      if(integrated&&result.collisions.length){const name=result.collisions[0].object+'@'+result.collisions[0].segment;portalDiagnostics.failures[name]=(portalDiagnostics.failures[name]??0)+1;}
      if (!result.collisions.length) return { ...candidate, points, result, cleared: !!cleared };
    }
    return null;
  }

  function enter() {
    if (current !== "outside" || transition) return;
    const portal = selectedPortal ?? pickPortal();
    if (!portal) return;
    status.hidden = true;
    const points = portal.points;
    const distances = pathLengths(points);
    entryStartedAt = performance.now();
    entryPath = { points: points.map((p) => p.toArray()), portal: portal.point.toArray(),
      uv: portal.uv, cleared: portal.cleared, clearance: portal.result };
    lastCrossing = null;
    entryProgress = 0;
    transition = { id: "overview", type: "entry" };
    syncControls();
    function finishEntry() {
      entryProgress = 1;
      settle("overview");
      room.focus({ preventScroll: true });
    }
    if (reduced.matches) {
      finishEntry();
      return;
    }
    function frame(now) {
      if (reduced.matches) {
        finishEntry();
        return;
      }
      const age = clamp((now - entryStartedAt) / 4200, 0, 1);
      const progress = T.MathUtils.smootherstep(age, 0, 1);
      const { position } = atPath(points, distances, progress);
      entryProgress = progress;
      if (!lastCrossing && position.z >= portal.point.z) {
        lastCrossing = { point: portal.point.toArray(), framePosition: position.toArray() };
      }
      const outside = shot("outside"), inside = shot("overview");
      const d = progress * distances.at(-1);
      const desk = vector([-.69, .80, -1.86]).sub(position).normalize();
      const tree = vector([.59, 1.18, -1.12]).sub(position).normalize();
      const revealTree = T.MathUtils.smoothstep(d, distances[3] + .05, distances[4] + .25);
      const aim = desk.lerp(tree, revealTree).normalize();
      const forward = vector([0, 0, 1]).lerp(aim, T.MathUtils.smoothstep(d, 0, distances[2])).normalize();
      orientation.position.copy(position);
      orientation.lookAt(position.clone().sub(forward));
      const passed = T.MathUtils.smoothstep(d, 0, distances[2]);
      const settleRoom = T.MathUtils.smoothstep(d, distances[5], distances.at(-1));
      const crossFov = view.clientWidth < view.clientHeight ? 79 : 69;
      apply({ position, quaternion: orientation.quaternion.slerp(inside.quaternion, settleRoom),
        fov: lerp(lerp(outside.fov, crossFov, passed), inside.fov, settleRoom),
        shift: lerp(outside.shift * (1 - passed), inside.shift, settleRoom),
        rise: lerp(outside.rise * (1 - passed), inside.rise, settleRoom) });
      if (age < 1) frameId = requestAnimationFrame(frame);
      else finishEntry();
    }
    frameId = requestAnimationFrame(frame);
  }

  function closeRoute(from, to, position, dest) {
    if([from,to].every(id=>id==='tree'||id==='hang'))return [position,dest];
    const home = shot("overview").position;
    if (from === "overview") return overviewRoute(to, position, dest);
    const inbound = overviewRoute(from, home, position).reverse();
    if (to === "overview") return inbound;
    return [...inbound, ...overviewRoute(to, home, dest).slice(1)];
  }

  function move(id, keyboard = false) {
    if (current === id && !transition) dispatchEvent(new CustomEvent('roomview', { detail: id }));
    if (current === "outside" || transition || current === id) return false;
    const sourceView = current;
    const source = looked(shot(sourceView));
    const destination = shot(id);
    let points = closeRoute(sourceView,id,source.position,destination.position);
    let result = integrated ? null : clearance(points);
    if(integrated){
      const a=source.position,b=destination.position;
      for(const candidate of [[a,b],[a,new T.Vector3(.28,1.37,.57),b],[a,new T.Vector3(.28,1.56,.52),new T.Vector3(.4,1.46,-.46),b]]){
        points=candidate;result=clearance(points,.046,true);if(!result.collisions.length)break;
      }
    }
    closePath = { from: sourceView, to: id, points: points.map((p) => p.toArray()), clearance: result };
    if (result.collisions.length) return false;
    if (keyboard && document.activeElement !== document.body) document.activeElement.blur();
    const began = performance.now();
    const duration = points.length > 2 ? SWITCH_MS * 1.5 : SWITCH_MS;
    const distances = pathLengths(points);
    transition = { id, type: "close" };
    syncControls();
    function frame(now) {
      const t = reduced.matches ? 1 : clamp((now - began) / duration, 0, 1);
      const ease = t * t * (3 - 2 * t);
      const finish = shot(id);
      const { position } = atPath(points, distances, ease);
      apply({ position, quaternion: source.quaternion.clone().slerp(finish.quaternion, ease),
        fov: lerp(source.fov, finish.fov, ease), shift: lerp(source.shift, finish.shift, ease),
        rise: lerp(source.rise, finish.rise, ease) });
      if (t < 1) frameId = requestAnimationFrame(frame);
      else {
        settle(id);
        if (keyboard) {
          if (id === "overview") keyboardViews.querySelector(`[data-view="${sourceView}"]`)?.focus({ preventScroll: true });
          else returnButton.focus({ preventScroll: true });
        } else if (id === "overview") room.focus({ preventScroll: true });
      }
    }
    if (reduced.matches) frame(began);
    else frameId = requestAnimationFrame(frame);
    return true;
  }

  function pick(x, y) {
    if(current==='tv'){const role=tapeTV?.pick(x,y);if(role)return role;}
    if (window.v11Hanging?.hit(x,y)) return 'tree';
    const hits = hitsAt(x,y);
    const hit = integrated ? hits.find(h=>blocking(h.object)) : hits[0];
    if(!hit)return null;
    return integrated ? tagged(hit.object,'pickRole') ?? null : objectView(nameOf(hit.object),hit.point);
  }

  for (const [id, label] of Object.entries(labels)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "keyboard";
    button.dataset.view = id;
    button.textContent = label;
    button.addEventListener("click", () => move(id, true));
    keyboardViews.append(button);
  }
  returnButton.addEventListener("click", (event) => move("overview", event.detail === 0));
  addEventListener("keydown", (event) => {
    if (event.key === "Escape" && move("overview", true)) event.preventDefault();
  });

  const canvas = renderer.domElement;
  const tapeTV=integrated?createTapeTV({root:integrated.scene,scene,camera,canvas,frame:()=>renderResting(),reducedMotion:()=>reduced.matches}):null;
  if(integrated) createRecordInteraction(integrated.scene,{scene,camera,canvas,current:()=>current,render:()=>renderer.render(scene,camera),reducedMotion:()=>reduced.matches});
  canvas.addEventListener("pointerdown", (event) => {
    if (current === "outside" || transition || event.button !== 0) return;
    if (activePointer && activePointer.id !== event.pointerId) activePointer.moved = true;
    if (!event.isPrimary || activePointer) return;
    const { pointerId: id, clientX: x, clientY: y } = event;
    activePointer = { id, x, y, target: pick(x, y), moved: false, yaw, pitch };
    canvas.setPointerCapture(id);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (activePointer?.id === event.pointerId) {
      if (Math.hypot(event.clientX - activePointer.x, event.clientY - activePointer.y) > 8) activePointer.moved = true;
      if(activePointer.moved){const range=current==='overview'?.16:.085; yaw=clamp(activePointer.yaw-(event.clientX-activePointer.x)*.002,-range,range); pitch=clamp(activePointer.pitch-(event.clientY-activePointer.y)*.002,-range*.65,range*.65); renderResting();}
    } else if (event.pointerType === "mouse") {
      canvas.classList.toggle("point", current !== "outside" && !transition && !!pick(event.clientX, event.clientY));
    }
  });
  function endPointer(event) {
    if (activePointer?.id !== event.pointerId) return;
    const pointer = activePointer;
    activePointer = null;
    if (event.type !== "pointerup" || pointer.moved || !pointer.target ||
        Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 8) return;
    if (pick(event.clientX, event.clientY) !== pointer.target) return;
    if(current==='hang' && pointer.target==='tree'){window.v1UI?.placeDraft(event.clientX,event.clientY);return;}
    if(tapeTV?.activate(pointer.target))return;
    move(pointer.target);
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(type, endPointer);
  canvas.addEventListener("pointerleave", () => canvas.classList.remove("point"));
  addEventListener("blur", () => { activePointer = null; });

  function resize() {
    const w = view.clientWidth, h = view.clientHeight;
    shots.clear();
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75, Math.sqrt(1000000 / (w * h))));
    renderer.setSize(w, h, false);
    if (!transition) renderResting();
  }
  addEventListener("resize", resize);
  const portalTimings = [];
  if (clear) {
    canvas.addEventListener("click", (event) => {
      if (current === "outside" && nameOf(hitsAt(event.clientX, event.clientY)[0]?.object ?? canvas) === "Window.OuterGlass") enter();
    });
  } else {
    await import("./frost-02.js");
    document.body.classList.add("outside");
    document.querySelector("#windowShot").hidden = false;
    glass.addEventListener("frostready", (event) => {
      const began = qa ? performance.now() : 0;
      selectedPortal = pickPortal(event.detail.cleared);
      if (qa) {
        if (portalTimings.length === 24) portalTimings.shift();
        portalTimings.push({ searchMs: performance.now() - began,
          accepted: !!selectedPortal, portal: selectedPortal?.point.toArray() ?? null });
      }
      if (!selectedPortal) {
        event.preventDefault();
        status.hidden = false;
        status.textContent = "再擦开一点，让镜头从清玻璃处穿过。";
      }
    });
    new MutationObserver(() => {
      if (document.body.classList.contains("inside")) enter();
    }).observe(document.body, { attributeFilter: ["class"] });
    addEventListener("frostreset", () => {
      cancelAnimationFrame(frameId);
      entryStartedAt = null;
      selectedPortal = null;
      room.inert = true;
      settle("outside");
    });
  }
  syncControls();
  resize();
  status.hidden = true;
  document.documentElement.dataset.ready = "true";

  const { mount } = await import('./features.js');
  const hanging = integrated ? {sync(){},hit(){return null}} : createHangingSystem({tree:groups.find(g=>g.name==='tree.glb'),meshes,nameOf,camera,
    canvas,render:()=>renderer.render(scene,camera),current:()=>current});
  window.v11Hanging = hanging;
  const savedCards=integrated?createSavedCardMeshes(scene):null;
  await mount({
    supports3DCards:!!savedCards,
    syncCards(items){if(savedCards){savedCards.sync(items);renderer.render(scene,camera);}},
      go: move, tapeTV,
    hanging,
    project(x, y, gift = false, anchor = null) {
      const attached=integrated&&!gift&&decodeTreePosition(anchor);
      if(attached)return screen(attached);
      const giftBox=boxes.gifts, giftCenter=giftBox.getCenter(new T.Vector3());
      return screen(gift ? (integrated ? new T.Vector3(giftCenter.x+(x-.5)*.60,giftCenter.y+y*.10,giftBox.max.z) :
        new T.Vector3(.25 + x * .65, .22 + y * .12, -.55)) :
        new T.Vector3(treeCenter.x+(x-.5)*branchWidth(y), treeBase+y*treeSpan, treeFace));
    },
    suggestSpot(){
      if(!integrated)return {x:.47,y:.53};
      const r=canvas.getBoundingClientRect();
      for(const [u,v] of [[.50,.39],[.47,.46],[.41,.36],[.55,.34],[.50,.51],[.43,.50]]){
        const s=this.place(r.left+r.width*u,r.top+r.height*v);
        if(s)return s;
      }
      return null;
    },
    place(clientX, clientY) {
      if(integrated){
        const at=locateVisibleBranch({x:clientX,y:clientY,hitsAt,blocking,nameOf,roleOf:m=>tagged(m,'pickRole'),camera});
        if(!at)return null;
        const y=clamp((at.y-treeBase)/treeSpan,0,1);
        return {x:clamp((at.x-treeCenter.x)/branchWidth(y)+.5,0,1),y,anchor:encodeTreePosition(at)};
      }
      const b = canvas.getBoundingClientRect();
      ray.setFromCamera(new T.Vector2(2 * (clientX-b.left)/b.width-1, 1-2*(clientY-b.top)/b.height), camera);
      const p = new T.Vector3();
      if (!ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,0,1), -treeFace), p)) return null;
      const y=clamp((p.y-treeBase)/treeSpan,0,1);
      return {x:clamp((p.x-treeCenter.x)/branchWidth(y)+.5,0,1),y};
    },
    current: () => current,
  });

  if(snow){
    let previous=performance.now();
    function fall(now){const dt=Math.min((now-previous)/1000,.06);previous=now;if(!document.hidden&&dt>0){tapeTV?.update(now/1000,current);if(!reduced.matches){snow.step(dt);practical.update(now/1000);}if(!transition && current!=="outside" && (!reduced.matches||current==="tv"))renderer.render(scene,camera);}requestAnimationFrame(fall);}
    requestAnimationFrame(fall);
  }
  if (qa) installQA();

  function installQA() {
    const gl = renderer.getContext();
    const gpu = gl.getExtension("WEBGL_debug_renderer_info");
    const pickNames = { tree: "Tree", gifts: "Gifts", desk: "Desk", tv: "CRT", record: "Turntable" };
    window.previewQA = {
      tapeTV,
      savedCardCount:()=>savedCards?.count()??0,
      state: () => ({ assetMode:integrated ? "v32" : "baseline", assetVariant:integrated?.variant??null, backdrop:!!integrated?.backdrop, sceneMeshCount:meshes.length, practical:practical?.count??null, current, transition, entryStartedAt, position: camera.position.toArray(), entryPath,
        lastCrossing, closePath, entryProgress, portalDiagnostics, fov: camera.fov,
        forward: camera.getWorldDirection(new T.Vector3()).toArray() }),
      stats: () => ({ framebuffer: [gl.drawingBufferWidth, gl.drawingBufferHeight], draws: renderer.info.render.calls,
        triangles: renderer.info.render.triangles, webgl: gl.getParameter(gl.VERSION),
        renderer: gpu && gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL), error: gl.getError() }),
      pick,
      targets: () => Object.fromEntries(Object.entries(pickNames).map(([id, name]) => {
        const uv = screen(vector(anchors[`Anchor.${name}`].threeXYZ_m));
        const pixel = [uv[0] * view.clientWidth, uv[1] * view.clientHeight];
        return [id, { uv, pixel, hit: pick(...pixel) }];
      })),
      subjectBounds: (id) => worldBounds(current === id ? shot(id).framingPoints : corners(boxes[id])),
      treeBounds: () => worldBounds(treePoints),
      exteriorProbes: (points) => points.map((probe) => {
        const point = vector(probe.pointThree_m);
        const delta = point.clone().sub(camera.position);
        const names = hitsAlong(camera.position, delta.clone().normalize(), delta.length() + .055, meshes)
          .map((hit) => nameOf(hit.object));
        return { uv: screen(point), layer: names[0], first: names.find((name) => name !== "Window.OuterGlass"),
          expected: probe.firstSolid };
      }),
      checkClosePaths: () => Object.fromEntries(Object.keys(labels).map((id) => [
        id, clearance(overviewRoute(id, shot("overview").position, shot(id).position)),
      ])),
      frozenClearance: () => clearance(savedRoute),
      portalTimings: () => portalTimings.slice(),
    };
  }
}

start().catch((error) => {
  console.error(error);
  status.hidden = false;
  status.textContent = `房间加载失败 · ${error.message}`;
  window.previewError = String(error);
});

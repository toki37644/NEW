import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { SWITCH_MS, closeShot, corners, fitSubjects, labels, lensGate, objectView, subjects, vector } from "./room-views.js";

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
  const contract = await response.json();
  const anchors = contract.anchorsAndCameras;
  const aperture = contract.windowApertureBlender;
  const draco = new DRACOLoader().setDecoderPath("./vendor/draco/").setDecoderConfig({ type: "wasm" });
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const groups = await Promise.all(contract.stageBGroups.map(async (file) => {
    const { scene } = await loader.loadAsync(`./assets/${file}`);
    scene.name = file;
    return scene;
  }));
  draco.dispose();
  const scene = new T.Scene();
  scene.background = new T.Color(0x101924);
  scene.add(...groups, new T.HemisphereLight(0xf4e5d8, 0x716050, .45));
  scene.updateMatrixWorld(true);
  const meshes = [];
  scene.traverse((object) => {
    if (object.isMesh) {
      object.geometry.computeBoundingBox();
      meshes.push(object);
    }
  });
  const collisionMeshes = meshes.filter((mesh) => nameOf(mesh) !== "Window.OuterGlass");
  const boxes = subjects(groups);
  const treeMeshes = meshes.filter((mesh) => nameOf(mesh).startsWith("Tree."));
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
  const reference = new T.PerspectiveCamera();
  const orientation = new T.Object3D();
  const shots = new Map();
  let current = "outside";
  let transition = null;
  let frameId = 0;
  let activePointer = null;
  let entryStartedAt = null;
  let selectedPortal = null;
  let lastCrossing = null;
  let entryPath = null;
  let closePath = null;

  function fixedShot(id) {
    const variant = view.clientWidth < view.clientHeight ? "phone" : "wide";
    const settings = anchors[`Camera.${id === "outside" ? "exterior" : "interior"}-${variant}`];
    reference.position.copy(vector(settings.threeXYZ_m));
    const portraitRoom = id === "overview" && variant === "phone";
    const direction = portraitRoom ? [.033, -.055, -.998] : settings.forwardThree;
    reference.lookAt(reference.position.clone().add(vector(direction)));
    const shift = lensGate(reference, settings, view.clientWidth, view.clientHeight);
    const fov = portraitRoom ?
      fitSubjects(reference, view.clientWidth / view.clientHeight, Object.values(boxes), reference.fov, .93) :
      reference.fov;
    return { position: reference.position.clone(), quaternion: reference.quaternion.clone(), fov, shift };
  }

  function shot(id) {
    if (!shots.has(id)) {
      shots.set(id, id === "outside" || id === "overview" ? fixedShot(id) :
        closeShot(id, view.clientWidth / view.clientHeight, boxes[id]));
    }
    return shots.get(id);
  }

  function apply(pose) {
    camera.position.copy(pose.position);
    camera.quaternion.copy(pose.quaternion);
    camera.fov = pose.fov;
    const w = view.clientWidth, h = view.clientHeight;
    camera.setViewOffset(w, h, pose.shift * w, 0, w, h);
    camera.updateMatrixWorld(true);
    renderer.render(scene, camera);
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
    apply(shot(current));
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
    current = id;
    if (id !== "outside") room.inert = false;
    syncControls();
    renderResting();
    announcement.textContent = labels[id] ?? (id === "overview" ? "室内全景" : "");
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

  function clearance(points, half = .10) {
    const collisions = [];
    let probes = 0;
    for (let i = 0; i < points.length - 1; i++) {
      const delta = points[i + 1].clone().sub(points[i]);
      const length = delta.length();
      if (length < .0001) continue;
      const direction = delta.divideScalar(length);
      for (const x of [-half, 0, half]) {
        for (const y of [-half, 0, half]) {
          for (const z of [-half, 0, half]) {
            probes++;
            const start = points[i].clone().add(new T.Vector3(x, y, z));
            const [hit] = hitsAlong(start, direction, length);
            if (hit) collisions.push({ segment: i, offset: [x, y, z], object: nameOf(hit.object) });
          }
        }
      }
    }
    return { probes, collisions };
  }

  function worldBounds(points) {
    const uv = points.map(screen);
    return [Math.min(...uv.map((p) => p[0])), Math.min(...uv.map((p) => p[1])),
      Math.max(...uv.map((p) => p[0])), Math.max(...uv.map((p) => p[1]))];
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
    const t = (d - distances[index]) / (distances[index + 1] - distances[index]);
    return { index, t, position: new T.Vector3().lerpVectors(points[index], points[index + 1], t) };
  }

  function approach(portal) {
    return [savedRoute[0], new T.Vector3(portal.x, portal.y, -2.93),
      portal, new T.Vector3(portal.x, portal.y, -2.12), ...savedRoute.slice(4)];
  }

  function pickPortal(cleared) {
    const rect = glass.getBoundingClientRect();
    const [left, right] = aperture.x;
    const [bottom, top] = aperture.z;
    const xs = [left, ...aperture.mullionOffsets_m.map((offset, i) => left + (right - left) * (i + 1) / 6 + offset), right];
    const ys = [bottom, ...aperture.transomOffsets_m.map((offset, i) => bottom + (top - bottom) * (i + 1) / 4 + offset), top];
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
    for (const candidate of candidates) {
      const points = approach(candidate.point);
      const result = clearance(points);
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
    transition = { id: "overview", type: "entry" };
    syncControls();
    function frame(now) {
      const age = clamp((now - entryStartedAt) / 4200, 0, 1);
      const progress = T.MathUtils.smootherstep(age, 0, 1);
      const { index, t, position } = atPath(points, distances, progress);
      if (!lastCrossing && position.z >= portal.point.z) {
        lastCrossing = { point: portal.point.toArray(), framePosition: position.toArray() };
      }
      const outside = shot("outside"), inside = shot("overview");
      const direction = (i) => vector(i === 0 ? [0, 0, 1] :
        i === points.length - 1 ? new T.Vector3(0, 0, -1).applyQuaternion(inside.quaternion).toArray() :
          anchors[`Path.0${i}`].forwardThree);
      const forward = direction(index).lerp(direction(index + 1), t).normalize();
      orientation.position.copy(position);
      orientation.lookAt(position.clone().sub(forward));
      apply({ position, quaternion: orientation.quaternion,
        fov: lerp(outside.fov, inside.fov, progress),
        shift: outside.shift * (1 - T.MathUtils.smoothstep(progress * distances.at(-1), 0, distances[2])) });
      if (age < 1) frameId = requestAnimationFrame(frame);
      else {
        settle("overview");
        room.focus({ preventScroll: true });
      }
    }
    frameId = requestAnimationFrame(frame);
  }

  function move(id, keyboard = false) {
    if (current === "outside" || transition || current === id) return false;
    const sourceView = current;
    const source = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov };
    const destination = shot(id);
    const points = [source.position];
    if (sourceView !== "overview" && id !== "overview") points.push(shot("overview").position);
    points.push(destination.position);
    const result = clearance(points);
    closePath = { from: sourceView, to: id, points: points.map((p) => p.toArray()), clearance: result };
    if (result.collisions.length) return false;
    if (keyboard && document.activeElement !== document.body) document.activeElement.blur();
    const began = performance.now();
    const duration = points.length === 3 ? SWITCH_MS * 1.5 : SWITCH_MS;
    const distances = pathLengths(points);
    transition = { id, type: "close" };
    syncControls();
    function frame(now) {
      const t = reduced.matches ? 1 : clamp((now - began) / duration, 0, 1);
      const ease = t * t * (3 - 2 * t);
      const finish = shot(id);
      const { position } = atPath(points, distances, ease);
      apply({ position, quaternion: source.quaternion.clone().slerp(finish.quaternion, ease),
        fov: lerp(source.fov, finish.fov, ease), shift: 0 });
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
    const [hit] = hitsAt(x, y);
    if (!hit) return null;
    return objectView(nameOf(hit.object), hit.point);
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
  canvas.addEventListener("pointerdown", (event) => {
    if (current === "outside" || transition || event.button !== 0) return;
    if (activePointer && activePointer.id !== event.pointerId) activePointer.moved = true;
    if (!event.isPrimary || activePointer) return;
    const { pointerId: id, clientX: x, clientY: y } = event;
    activePointer = { id, x, y, target: pick(x, y), moved: false };
    canvas.setPointerCapture(id);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (activePointer?.id === event.pointerId) {
      if (Math.hypot(event.clientX - activePointer.x, event.clientY - activePointer.y) > 8) activePointer.moved = true;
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
    if (pick(event.clientX, event.clientY) === pointer.target) move(pointer.target);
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
  if (clear) {
    canvas.addEventListener("click", (event) => {
      if (current === "outside" && nameOf(hitsAt(event.clientX, event.clientY)[0]?.object ?? canvas) === "Window.OuterGlass") enter();
    });
  } else {
    await import("./frost-02.js");
    document.body.classList.add("outside");
    document.querySelector("#windowShot").hidden = false;
    glass.addEventListener("frostready", (event) => {
      selectedPortal = pickPortal(event.detail.cleared);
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

  if (qa) installQA();

  function installQA() {
    const gl = renderer.getContext();
    const gpu = gl.getExtension("WEBGL_debug_renderer_info");
    const pickNames = { tree: "Tree", gifts: "Gifts", desk: "Desk", tv: "CRT", record: "Turntable" };
    window.previewQA = {
      state: () => ({ current, transition, entryStartedAt, position: camera.position.toArray(), entryPath,
        lastCrossing, closePath, forward: camera.getWorldDirection(new T.Vector3()).toArray() }),
      stats: () => ({ framebuffer: [gl.drawingBufferWidth, gl.drawingBufferHeight], draws: renderer.info.render.calls,
        triangles: renderer.info.render.triangles, webgl: gl.getParameter(gl.VERSION),
        renderer: gpu && gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL), error: gl.getError() }),
      pick,
      targets: () => Object.fromEntries(Object.entries(pickNames).map(([id, name]) => {
        const uv = screen(vector(anchors[`Anchor.${name}`].threeXYZ_m));
        const pixel = [uv[0] * view.clientWidth, uv[1] * view.clientHeight];
        return [id, { uv, pixel, hit: pick(...pixel) }];
      })),
      subjectBounds: (id) => worldBounds(corners(boxes[id])),
      treeBounds() {
        const point = new T.Vector3();
        const uv = [1, 1, 0, 0];
        for (const mesh of treeMeshes) {
          const positions = mesh.geometry.getAttribute("position");
          for (let i = 0; i < positions.count; i++) {
            point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld).project(camera);
            const x = (point.x + 1) / 2, y = (1 - point.y) / 2;
            uv[0] = Math.min(uv[0], x); uv[1] = Math.min(uv[1], y);
            uv[2] = Math.max(uv[2], x); uv[3] = Math.max(uv[3], y);
          }
        }
        return uv;
      },
      exteriorProbes: (points) => points.map((probe) => {
        const point = vector(probe.pointThree_m);
        const delta = point.clone().sub(camera.position);
        const names = hitsAlong(camera.position, delta.clone().normalize(), delta.length() + .055, meshes)
          .map((hit) => nameOf(hit.object));
        return { uv: screen(point), layer: names[0], first: names.find((name) => name !== "Window.OuterGlass"),
          expected: probe.firstSolid };
      }),
      checkClosePaths: () => Object.fromEntries(Object.keys(labels).map((id) => [
        id, clearance([shot("overview").position, shot(id).position]),
      ])),
      frozenClearance: () => clearance(savedRoute),
    };
  }
}

start().catch((error) => {
  console.error(error);
  status.hidden = false;
  status.textContent = `房间加载失败 · ${error.message}`;
  window.previewError = String(error);
});

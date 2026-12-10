import * as T from "three";

export const labels = { tree: "圣诞树", gifts: "树下礼物", desk: "书桌", tv: "电视", record: "唱片机" };
export const vector = (xyz) => new T.Vector3(...xyz);
export const SWITCH_MS = 640;

const shots = {
  hang: {position:[.59,1.42,.49],aim:[.59,1.55,-1.12]},
  tree: { position: [.59, 1.42, .49], aim: [.59, 1.42, -1.12] },
  gifts: { position: [.575, .236, .30], aim: [.575, .236, -.77] },
  desk: { position: [-.93, 1.16, -1.34], aim: [-.93, .765, -2.17] },
  tv: { position: [1.49, .94, -.79], aim: [1.912, .94, -.79] },
  record: { position: [1.60, .855, -1.62], aim: [1.96, .611, -1.62] },
};
export const exteriorEye = [.925, 1.5, -3.42];
export const overviewEye = [.05, 1.43, 2.83];
const mediaAisle = [1.48, 1.24, -.26];

const volumes = {
  tv: [[1.910, .632, -1.127], [2.466, 1.245, -.373]],
  record: [[1.775, .518, -1.834], [2.147, .693, -1.341]],
  desk: [[-2.097, .640, -2.274], [.235, .769, -1.722]],
};
const inVolume = (p, [min, max]) =>
  p.x >= min[0] && p.x <= max[0] && p.y >= min[1] && p.y <= max[1] && p.z >= min[2] && p.z <= max[2];

export function objectView(name, point) {
  if (name.startsWith("Tree.")) return "tree";
  if (name.startsWith("Gift.")) return "gifts";
  if (name.startsWith("Letter.") || name === "Desk.Furniture" && inVolume(point, volumes.desk)) return "desk";
  if (name.startsWith("CRT.Screen") || name === "Media.Furniture" && inVolume(point, volumes.tv)) return "tv";
  if (name.startsWith("Record.Disc") || name === "Media.Furniture" && inVolume(point, volumes.record)) return "record";
  return null;
}

export function corners(box) {
  return [box.min.x, box.max.x].flatMap((x) => [box.min.y, box.max.y].flatMap((y) =>
    [box.min.z, box.max.z].map((z) => new T.Vector3(x, y, z))));
}

export function subjects(groups) {
  const box = (group) => new T.Box3().setFromObject(groups.find((entry) => entry.name === `${group}.glb`), true);
  return {
    tree: box("tree"), gifts: box("gifts"), desk: box("study"),
    tv: new T.Box3(...volumes.tv.map(vector)), record: new T.Box3(...volumes.record.map(vector)),
    hearth: new T.Box3(vector([-3.182, .02, -2.087]), vector([-2.822, 1.10, -1.252])),
  };
}

export function vertexPoints(meshes) {
  return meshes.flatMap((mesh) => {
    const values = mesh.geometry.getAttribute("position");
    return Array.from({ length: values.count }, (_, i) =>
      new T.Vector3().fromBufferAttribute(values, i).applyMatrix4(mesh.matrixWorld));
  });
}

export function framedShot(position, aim, aspect, points, margin = [.92, .92]) {
  const camera = new T.PerspectiveCamera();
  camera.position.copy(position);
  camera.lookAt(aim);
  camera.updateMatrixWorld();
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
  const local = new T.Vector3();
  for (const point of points) {
    local.copy(point).applyMatrix4(camera.matrixWorldInverse);
    if (local.z >= -.045) continue;
    const x = -local.x / local.z;
    const y = -local.y / local.z;
    left = Math.min(left, x); right = Math.max(right, x);
    bottom = Math.min(bottom, y); top = Math.max(top, y);
  }
  const tan = Math.max((right - left) / (2 * aspect * margin[0]), (top - bottom) / (2 * margin[1]));
  return { position, quaternion: camera.quaternion, fov: T.MathUtils.radToDeg(2 * Math.atan(tan)),
    shift: (right + left) / (4 * tan * aspect), rise: -(top + bottom) / (4 * tan),
    framingPoints: points };
}

const boxPoints = (min, max) => corners(new T.Box3(vector(min), vector(max)));

function recordDetail(portrait) {
  const rim = Array.from({ length: 64 }, (_, i) => {
    const angle = i * Math.PI / 32;
    return vector([1.96 + .131 * Math.cos(angle), .606, -1.62 + .131 * Math.sin(angle)]);
  });
  const arm = [[2.083, .657, -1.758], [1.973, .647, -1.533], [1.963, .628, -1.515]];
  return portrait ? [...rim.filter((point) => point.z >= -1.689), ...arm.slice(1).map(vector)]
    : rim.concat(arm.map(vector));
}

export function closeShot(id, aspect, boxes, treePoints) {
  const portrait = aspect < 1;
  const shot = shots[id];
  const subject = {
    hang: () => treePoints.filter(p => p.y > 1.06 && p.y < 1.87),
    tree: () => portrait ? treePoints : treePoints.filter((p) => p.y > 1.03 && p.y < 1.86),
    gifts: () => corners(boxes.gifts),
    desk: () => [
      ...boxPoints([-.99, .775, -2.06], [portrait ? -.58 : -.51, .788, -1.87]),
      vector([-.77, portrait ? 1.13 : 1.02, -2.34]), vector([-.77, .728, -1.746]),
    ],
    tv: () => boxPoints([1.91, .74, -1.066], [1.924, 1.14, -.514]),
    record: () => recordDetail(portrait),
  };
  const margins = { desk: [.91, .985], tv: [.77, .73], record: portrait ? [.945, .90] : [.88, .84] };
  const margin = margins[id] ?? (id === "tree" && !portrait ? [.93, .92] : [.92, .92]);
  const eye = vector(shot.position);
  if (id === "tree" && !portrait) eye.z = .37;
  const aim = vector(shot.aim);
  if (id === "desk" && portrait) {
    eye.set(-.93, 1.35, -1.46);
    aim.set(-.93, .765, -2.11);
  }
  const pose = framedShot(eye, aim, aspect, subject[id](), margin);
  if (id === "desk") {
    pose.deskPool = true;
    if (portrait) {
      const letter = vector([-.83, .772, -1.90]).sub(eye).applyQuaternion(pose.quaternion.clone().invert());
      const tangent = .56;
      pose.fov = T.MathUtils.radToDeg(2 * Math.atan(tangent));
      pose.shift = .5 - letter.x / (2 * tangent * aspect * letter.z) - .41;
      pose.rise = .5 + letter.y / (2 * tangent * letter.z) - .69;
    }
  }
  if (id === "tv") {
    pose.rise += portrait ? .020 : .033;
    if (portrait) pose.shift += .018;
  }
  return pose;
}

export function overviewRoute(id, start, finish) {
  return id === "tv" || id === "record" ? [start, vector(mediaAisle), finish] : [start, finish];
}

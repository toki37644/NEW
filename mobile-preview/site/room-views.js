import * as T from "three";

export const labels = { tree: "圣诞树", gifts: "树下礼物", desk: "书桌", tv: "电视", record: "唱片机" };
export const vector = (xyz) => new T.Vector3(...xyz);
export const SWITCH_MS = 640;

// 04's view IDs, eased switch duration and portrait-fit behavior are retained.
// Positions are measured in the 03B room rather than the placeholder 04 room.
const shots = {
  tree: { position: [.61, 1.47, 1.82], aim: [.59, 1.48, -1.12], fov: 57 },
  gifts: { position: [.27, .72, 1.20], aim: [.59, .19, -.77], fov: 34 },
  desk: { position: [-1.34, 1.47, 1.03], aim: [-.93, .61, -1.92], fov: 36 },
  tv: { position: [.61, 1.17, .37], aim: [2.12, .93, -.75], fov: 36 },
  record: { position: [1.40, 1.36, -.55], aim: [1.96, .56, -1.59], fov: 38 },
};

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

export function fitSubjects(camera, aspect, boxes, minimumFov, margin = .86) {
  camera.updateMatrixWorld();
  let tan = Math.tan(T.MathUtils.degToRad(minimumFov / 2));
  for (const box of boxes) {
    for (const corner of corners(box)) {
      corner.applyMatrix4(camera.matrixWorldInverse);
      tan = Math.max(tan, Math.abs(corner.x / corner.z) / (aspect * margin), Math.abs(corner.y / corner.z) / margin);
    }
  }
  return T.MathUtils.radToDeg(2 * Math.atan(tan));
}

export function closeShot(id, aspect, box) {
  const shot = shots[id];
  const camera = new T.PerspectiveCamera();
  camera.position.copy(vector(shot.position));
  camera.lookAt(vector(shot.aim));
  // Fit the actual 3D subject while keeping the camera inside the room.
  const fov = fitSubjects(camera, aspect, [box], shot.fov);
  return {
    position: camera.position, quaternion: camera.quaternion,
    fov, shift: 0,
  };
}

export function lensGate(camera, settings, width, height) {
  const aspect = width / height;
  const referenceAspect = settings.aspect === "phone" ? 9 / 16 : 16 / 9;
  const referenceTan = 36 / (2 * settings.lens_mm * Math.max(1, referenceAspect));
  const tan = referenceTan * Math.max(1, referenceAspect / aspect);
  camera.fov = T.MathUtils.radToDeg(2 * Math.atan(tan));
  camera.aspect = aspect;
  const shift = settings.threeFullWidthShiftFraction * referenceAspect * referenceTan / (aspect * tan);
  camera.setViewOffset(width, height, shift * width, 0, width, height);
  return shift;
}

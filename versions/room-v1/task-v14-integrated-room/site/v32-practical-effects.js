import * as T from 'three';

export function createV32PracticalEffects(root, opts = {}) {
  const salt = (i) => ((i * 27644437) % 1009) / 1009;
  const lightPhases = new Map();
  const flameMeshes = [];
  let star = null;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (o.userData?.runtimeFx === 'topper') star ??= o;
    if (o.userData?.runtimeFx === 'fire') flameMeshes.push(o);
    if (!o.isMesh) return;
    for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
      const match = m?.name?.match(/warm micro-light phase (\d+)/i);
      if (match && m.emissive && !lightPhases.has(m.uuid)) {
        const phase = Number(match[1]);
        if (phase >= 8) lightPhases.set(m.uuid, {m, phase});
      }
    }
  });
  const pivots = [];
  for (const [i, o] of flameMeshes.entries()) {
    const parent = o.parent;
    if (!parent) continue;
    const bound = new T.Box3().setFromObject(o, true);
    if (bound.isEmpty()) continue;
    const point = bound.getCenter(new T.Vector3());
    point.y = bound.min.y;
    const pivot = new T.Group();
    parent.add(pivot);
    parent.worldToLocal(point);
    pivot.position.copy(point);
    pivot.updateWorldMatrix(true, false);
    pivot.attach(o);
    pivots.push({i, pivot});
  }
  let sparkle = null;
  let starOrigin = null;
  let starHalo = null;
  let starMat = null;
  if (star?.isMesh && star.material?.emissive) {
    starMat = star.material.clone();
    star.material = starMat;
    starMat.emissive.set(0xff8032);
    starMat.emissiveIntensity = .52;
  }
  if (star) {
    const b = new T.Box3().setFromObject(star, true);
    if (!b.isEmpty()) {
      starOrigin = root.worldToLocal(b.getCenter(new T.Vector3()));
      sparkle = new T.PointLight(0xffbc69, 1.2, .46, 2);
      sparkle.name = 'V32 animated local reflection on gold star';
      root.add(sparkle);
      const glow = document.createElement('canvas');
      glow.width = glow.height = 96;
      const ctx = glow.getContext('2d');
      const gradient = ctx.createRadialGradient(48, 48, 0, 48, 48, 47);
      gradient.addColorStop(0, 'rgba(255,183,102,.78)');
      gradient.addColorStop(.26, 'rgba(255,169,78,.48)');
      gradient.addColorStop(.54, 'rgba(255,129,44,.16)');
      gradient.addColorStop(1, 'rgba(255,129,44,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 96, 96);
      const map = new T.CanvasTexture(glow);
      map.colorSpace = T.SRGBColorSpace;
      starHalo = new T.Sprite(new T.SpriteMaterial({
        map, opacity: .72, transparent: true, blending: T.AdditiveBlending,
        depthWrite: false, depthTest: true, toneMapped: false
      }));
      starHalo.name = 'Warm falloff behind the champagne star';
      starHalo.position.copy(starOrigin);
      const size = b.getSize(new T.Vector3()).y;
      starHalo.scale.setScalar(size * 2.75);
      starHalo.raycast = () => {};
      root.add(starHalo);
    }
  }
  return {
    count: {twinkleGroups: lightPhases.size, flameParts: pivots.length, goldLocalLight: !!sparkle, goldEmission: !!starMat, goldHalo: !!starHalo},
    update(seconds) {
      const t = opts.reducedMotion?.() ? .65 : seconds;
      for (const {m, phase} of lightPhases.values()) {
        const pulse = Math.pow(Math.max(0, Math.sin(t * (2.3 + salt(phase) * 3) + phase * 1.72)), 6);
        m.emissiveIntensity = .95 + pulse * (3.2 + salt(phase + 1) * 4.3);
      }
      for (const {i, pivot} of pivots) {
        pivot.scale.y = 1 + .16 * Math.sin(t * (5.4 + salt(i)) + 1.47 * i)
                         + .065 * Math.sin(t * 10.8 + 2.22 * i);
        pivot.rotation.z = .042 * Math.sin(t * 5.2 + i * .84);
      }
      if (starMat) starMat.emissiveIntensity = .44 + .33 * Math.pow(.5 + .5 * Math.sin(t * 1.8), 1.85);
      if (starHalo) starHalo.material.opacity = .56 + .20 * (.5 + .5 * Math.sin(t * 1.8 - .28));
      if (sparkle && starOrigin) {
        sparkle.position.set(starOrigin.x + .16 * Math.sin(t * 1.5),
          starOrigin.y + .063 + .043 * Math.sin(t * 1.85),
          starOrigin.z + .16 * Math.cos(t * 1.5));
        sparkle.intensity = .85 + .45 * Math.sin(t * 1.8) ** 2;
      }
    }
  };
}


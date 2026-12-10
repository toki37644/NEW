import * as T from 'three';

// Read the actual primary twig pyramids, not their camera projection or bounding box.
// Weld normal-split vertices by position, recover connected twig components, then
// retain components whose four-point root ring begins next to the trunk.
export function branchAnchors(tree,meshes,nameOf){
  const center=new T.Vector3(.59,0,-1.12);tree.worldToLocal(center);
  const branches=[];
  for(const m of meshes){
    if(nameOf(m)!=='Tree.FirNeedles')continue;
    const a=m.geometry.attributes.position, index=m.geometry.index;
    const points=[],lookup=new Map(),weld=[],parent=[];
    for(let i=0;i<a.count;i++){
      const p=new T.Vector3().fromBufferAttribute(a,i);m.localToWorld(p);tree.worldToLocal(p);
      const key=p.toArray().map(v=>Math.round(v*100000)).join(',');
      let id=lookup.get(key);if(id===undefined){id=points.length;lookup.set(key,id);points.push(p);parent.push(id);}weld.push(id);
    }
    const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
    const join=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent[b]=a;};
    const count=index?index.count:a.count;
    for(let i=0;i<count;i+=3){const p=[0,1,2].map(k=>weld[index?index.getX(i+k):i+k]);join(p[0],p[1]);join(p[1],p[2]);}
    const components=new Map();points.forEach((p,i)=>{const id=find(i);if(!components.has(id))components.set(id,[]);components.get(id).push(p);});
    const radial=p=>Math.hypot(p.x-center.x,p.z-center.z);
    for(const pts of components.values()){
      if(pts.length!==5)continue;
      pts.sort((a,b)=>radial(a)-radial(b));
      const base=pts.slice(0,4).reduce((v,p)=>v.add(p),new T.Vector3()).multiplyScalar(.25), tip=pts[4];
      if(radial(base)>.12||base.distanceTo(tip)<.16||base.y<.62||base.y>2.55)continue;
      branches.push({base,tip,angle:Math.atan2(tip.x-center.x,tip.z-center.z)});
    }
  }
  // Quantized branch identity is independent of Draco vertex/material ordering.
  branches.sort((a,b)=>a.base.y-b.base.y||a.angle-b.angle);
  const anchors=[];
  for(const b of branches){
    for(const t of [.70,.86,.97]){
      const p=b.base.clone().lerp(b.tip,t);
      const id=`branch-v1-${Math.round(b.base.y*1000)}-${Math.round((b.angle+Math.PI)*1000)}-${Math.round(t*100)}`;
      anchors.push({id,position:p.toArray(),yaw:b.angle,branchStart:b.base.toArray(),branchEnd:b.tip.toArray(),fraction:t});
    }
  }
  if(!anchors.length)throw Error('没有识别到稳定枝条挂点，已停止挂饰加载。');
  return anchors;
}

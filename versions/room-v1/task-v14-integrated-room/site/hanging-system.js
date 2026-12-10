import * as T from 'three';
import {branchAnchors} from './branch-anchors.js';
import {createHangingProp,disposeProp} from './hanging-props.js';
import {imageURL} from './api.js';

export function createHangingSystem({tree,meshes,nameOf,camera,canvas,render,current}){
  const anchors=branchAnchors(tree,meshes,nameOf), byId=new Map(anchors.map(a=>[a.id,a]));
  const root=new T.Group();root.name='V11.BranchAttachments';tree.add(root);
  const materials={};
  tree.traverse(o=>{if(o.isMesh)for(const mat of [o.material].flat()){
    const key={'03 Velvet cranberry':'red','03 Champagne metallic':'gold','03 Kraft ivory':'ivory','03 Warm iron':'iron'}[mat.name];if(key)materials[key]=mat;
  }});
  if(Object.keys(materials).length!==4)throw Error('未找到原树挂饰材质。');
  const records=new Map(),ray=new T.Raycaster(),loader=new T.TextureLoader();
  let callbacks={},room=null,drag=null;
  const world=a=>tree.localToWorld(new T.Vector3(...a.position));
  function legacy(item){
    const target=new T.Vector3(.59+(item.x-.5)*(.95-item.y*.65),.65+item.y*1.5,-.77);
    tree.worldToLocal(target);
    return anchors.reduce((best,a)=>new T.Vector3(...a.position).distanceToSquared(target)<new T.Vector3(...best.position).distanceToSquared(target)?a:best,anchors[0]);
  }
  function resolve(item){return byId.get(item.anchor)||legacy(item);}
  function pose(record,anchor){
    record.anchor=anchor;record.object.position.fromArray(anchor.position);
    // Model orientation depends on branch azimuth, never the active camera.
    record.object.rotation.set(0,anchor.yaw,0);record.object.updateMatrixWorld(true);
  }
  function data(anchor){
    const w=world(anchor),y=T.MathUtils.clamp((w.y-.65)/1.5,0,1);
    return {anchor:anchor.id,x:T.MathUtils.clamp((w.x-.59)/(.95-y*.65)+.5,0,1),y};
  }
  function exposure(a){
    let visible=0;
    for(const x of [-.045,0,.045])for(const y of [-.065,-.11,-.155]){
      const p=new T.Vector3(x,y,.007).applyAxisAngle(new T.Vector3(0,1,0),a.yaw).add(new T.Vector3(...a.position));tree.localToWorld(p);
      const delta=p.clone().sub(camera.position),length=delta.length();ray.set(camera.position,delta.normalize());ray.near=.045;ray.far=length-.003;
      if(!ray.intersectObjects(meshes,false).length)visible++;
    }
    ray.far=camera.far;
    return visible;
  }
  function setRay(x,y){const b=canvas.getBoundingClientRect();ray.setFromCamera(new T.Vector2((x-b.left)/b.width*2-1,1-(y-b.top)/b.height*2),camera);}
  function pick(x,y){
    setRay(x,y);
    const hit=ray.intersectObjects([...meshes,root],true)[0];
    return hit?.object.userData.itemId||null;
  }
  function nearest(x,y){
    const b=canvas.getBoundingClientRect();let best=null,score=Infinity;
    for(const a of anchors){
      const w=world(a),p=w.clone().project(camera);
      if(p.z>1||p.z< -1)continue;
      const distance=(b.left+(p.x+1)*b.width/2-x)**2+(b.top+(1-p.y)*b.height/2-y)**2;
      if(distance>=score)continue;
      // Do not snap through the tree to an invisible rear branch. Thin needles
      // immediately around the target are accepted as the attachment contact.
      const delta=w.clone().sub(camera.position),length=delta.length();
      ray.set(camera.position,delta.normalize());ray.near=.045;ray.far=length-.065;
      const blocked=ray.intersectObjects(meshes,false).length>0;
      ray.far=camera.far;
      if(blocked)continue;
      best=a;score=distance;
    }
    ray.near=.045;ray.far=camera.far;
    return best;
  }
  canvas.addEventListener('pointerdown',e=>{
    if(current()!=='tree'||e.button!==0)return;
    const id=pick(e.clientX,e.clientY);if(!id)return;
    e.stopImmediatePropagation();const r=records.get(id);
    drag={id,x:e.clientX,y:e.clientY,moved:false,editable:callbacks.canMove?.(r.item)};
    canvas.setPointerCapture(e.pointerId);
  },true);
  canvas.addEventListener('pointermove',e=>{
    if(!drag)return;e.stopImmediatePropagation();
    if(!drag.editable||Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return;
    const anchor=nearest(e.clientX,e.clientY);if(!anchor)return;
    drag.moved=true;const r=records.get(drag.id);pose(r,anchor);
    callbacks.onMove?.(r.item,data(anchor));render();
  },true);
  canvas.addEventListener('pointerup',e=>{
    if(!drag){
      // In overview, clicking an actual hanging object enters the existing tree shot.
      return;
    }
    e.stopImmediatePropagation();const done=drag;drag=null;
    if(!done.moved)callbacks.onSelect?.(done.id);
  },true);
  for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{drag=null;},true);

  return {
    initial(){
      const candidate=anchors.filter(a=>a.fraction===.97&&world(a).z>-.99&&world(a).y>1.2&&world(a).y<1.9).filter(a=>[...records.values()].every(r=>new T.Vector3(...r.anchor.position).distanceTo(new T.Vector3(...a.position))>.19));
      const ranked=candidate.map(a=>({a,score:exposure(a)*10-Math.abs(a.yaw)*2-Math.abs(world(a).y-1.55)}));
      return data(ranked.sort((a,b)=>b.score-a.score)[0]?.a||legacy({x:.5,y:.55}));
    },
    sync(items,options){
      callbacks=options;room=options.room;
      const next=new Set(items.map(i=>i.id));
      for(const [id,r] of records)if(!next.has(id)){root.remove(r.object);disposeProp(r.object);r.texture?.dispose();records.delete(id);}
      for(const item of items){
        let r=records.get(item.id);
        if(!r){
          const object=createHangingProp(item,materials,null);root.add(object);
          r={item,object,texture:null};records.set(item.id,r);
          if(item.kind==='photo'){
            loader.load(item.preview||imageURL(room,item.image),texture=>{
              if(records.get(item.id)!==r){texture.dispose();return;}
              texture.colorSpace=T.SRGBColorSpace;
              // Crop to the printable frame without stretching faces or the sample.
              const aspect=texture.image.width/texture.image.height,target=.112/.123;
              if(aspect>target){texture.repeat.x=target/aspect;texture.offset.x=(1-texture.repeat.x)/2;}
              else{texture.repeat.y=aspect/target;texture.offset.y=(1-texture.repeat.y)/2;}
              texture.needsUpdate=true;r.texture=texture;
              root.remove(r.object);disposeProp(r.object);r.object=createHangingProp(r.item,materials,texture);root.add(r.object);pose(r,resolve(r.item));render();
            },undefined,()=>callbacks.onError?.('照片暂时未加载，请刷新重试。'));
          }
        }
        r.item=item;pose(r,resolve(item));
      }
      render();
    },
    hit:pick,
    anchorScreen(id){const a=byId.get(id);if(!a)return null;const p=world(a).project(camera),b=canvas.getBoundingClientRect();return [b.left+(p.x+1)*b.width/2,b.top+(1-p.y)*b.height/2];},
    depthEvidence(){
      return [...records.values()].map(r=>{
        let depthTest=true,depthWrite=true; r.object.traverse(o=>{if(o.isMesh){depthTest&&=o.material.depthTest;depthWrite&&=o.material.depthWrite;}});
        let visible=0,occludedByTree=0;
        for(let x=-3;x<=3;x++)for(let y=-3;y<=3;y++){
          const point=r.object.localToWorld(new T.Vector3(x*.014,(r.item.kind==='photo'?-.11:-.095)+y*.014,r.item.kind==='photo'?.007:.045));
          const delta=point.clone().sub(camera.position);ray.set(camera.position,delta.clone().normalize());ray.near=.045;ray.far=delta.length()+.08;
          const hits=ray.intersectObjects([...meshes,root],true),own=hits.find(h=>h.object.userData.itemId===r.item.id);
          if(own){if(hits[0].object.userData.itemId===r.item.id)visible++;else if(nameOf(hits[0].object).startsWith('Tree.'))occludedByTree++;}
        }
        ray.far=camera.far;
        return {id:r.item.id,depthTest,depthWrite,visibleSamples:visible,treeOccludedSamples:occludedByTree};
      });
    },
    state(){
      return {anchorCount:anchors.length,anchors,items:[...records.values()].map(r=>({id:r.item.id,kind:r.item.kind,storedAnchor:r.item.anchor||null,resolvedAnchor:r.anchor.id,local:r.object.position.toArray(),world:r.object.getWorldPosition(new T.Vector3()).toArray(),quaternion:r.object.quaternion.toArray(),photoReady:!!r.texture,parts:r.object.children.map(o=>o.name),triangles:(()=>{let n=0;r.object.traverse(o=>{if(o.isMesh)n+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;});return n;})()}))};
    },
    screen(id){const r=records.get(id);if(!r)return null;const p=r.object.localToWorld(new T.Vector3(0,r.item.kind==='photo'?-.12:-.095,.007)).project(camera),b=canvas.getBoundingClientRect();return [b.left+(p.x+1)*b.width/2,b.top+(1-p.y)*b.height/2];},
  };
}

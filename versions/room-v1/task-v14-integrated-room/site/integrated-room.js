import * as T from 'three';
import {framedShot,vector,corners} from './room-views.js';
const aliases={overview:['room','overview'],desk:['write','desk'],hang:['hang'],tree:['read','share','read-share','tree'],record:['music','record'],tv:['memories','tv'],gifts:['gifts'],outside:['outside','exterior']};
const anchorNames={tree:'Tree',gifts:'Gifts',desk:'Desk',tv:'CRT',record:'Turntable'};
export function tagged(object,key){
  for(let n=object;n;n=n.parent)if(n.userData?.[key]!==undefined)return n.userData[key];
}
export async function loadIntegrated(loader){
  try{
    const r=await fetch('./assets/web-contract-v32.json',{cache:'no-store'});if(!r.ok)return null;
    const c=await r.json();
    if(!c.stageBGroups?.includes('room-v32.glb')||!c.windowApertureBlender||!c.routeThreePolyline?.length||!c.stations?.length||!c.anchorsAndCameras)throw Error('invalid contract');
    const preferFull=new URLSearchParams(location.search).has('full');
    const names=preferFull?['room-v32.glb']:['room-v32-lite-tuned.glb','room-v32-lite.glb','room-v32.glb'];
    for(const variant of names){
      try{const {scene}=await loader.loadAsync('./assets/'+variant);scene.name=variant;
        let backdrop=null;
        if(!new URLSearchParams(location.search).has('nobackdrop')){
          try{backdrop=(await loader.loadAsync('./assets/night-exterior-local-only.glb')).scene;
            backdrop.traverse(o=>{o.userData.nonBlocking=true;});scene.add(backdrop);}
          catch{/* optional owner-local image plane */}
        }
        return {contract:c,scene,variant,backdrop:!!backdrop};}
      catch(e){if(variant===names.at(-1))throw e;}
    }
  }catch(e){console.warn('新版场景无法加载，保留旧版：',e.message);return null;}
}
export function integratedBoxes(meshes,anchors){
  const out={};
  for(const [id,name] of Object.entries(anchorNames)){
    const b=new T.Box3();for(const m of meshes)if(tagged(m,'pickRole')===id)b.expandByObject(m,true);
    if(b.isEmpty()){
      const p=anchors['Anchor.'+name]?.threeXYZ_m;
      if(!p)throw Error('missing pick anchor: '+ id);
      const point=vector(p);b.set(point.clone().addScalar(-.18),point.clone().addScalar(.18));
    }
    out[id]=b;
  }
  return out;
}
export function stationShot(id,contract,aspect,boxes,treePoints){
  const keys=aliases[id]||[];
  const cfg=contract.stations.find(s=>keys.some(k=>s.id.toLowerCase()===k));
  const x=cfg?.threeYUpMeters;
  if(!x)return null;
  const eye=vector(x.position),aim=vector(x.lookAtUnitDistance);
  const points=id==='overview'?Object.values(boxes).flatMap(corners):id==='tree'?treePoints:
    id==='hang'?treePoints.filter(p=>p.y>.9&&p.y<1.95):boxes[id]?corners(boxes[id]):treePoints;
  const pose=framedShot(eye,aim,aspect,points.length?points:treePoints,[.88,.9]);
  return pose;
}

export function exteriorSnow(){
  const count=560, arr=new Float32Array(count*3), speeds=new Float32Array(count);
  for(let i=0;i<count;i++){
    const k=3*i;arr[k]=-3+Math.random()*6;arr[k+1]=.36+Math.random()*3.22;arr[k+2]=-2.64-Math.random()*4.8;speeds[i]=.30+Math.random()*.65;
  }
  const g=new T.BufferGeometry(),p=new T.BufferAttribute(arr,3);g.setAttribute('position',p);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{tone:{value:new T.Color(0xcbdffc)}},
    vertexShader:'void main(){vec4 q=modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(7./max(0.7,-q.z),1.0,4.5);gl_Position=projectionMatrix*q;}',
    fragmentShader:'uniform vec3 tone;void main(){float d=length(gl_PointCoord-.5);float a=(1.-smoothstep(.09,.5,d))*.56;gl_FragColor=vec4(tone,a);}'
  });
  const points=new T.Points(g,material);points.name='Runtime exterior volumetric snow';points.frustumCulled=false;
  return {points,step(dt){for(let i=0;i<count;i++){let k=3*i;arr[k+1]-=dt*speeds[i];arr[k]+=(.045+.032*Math.sin(arr[k+2]))*dt;if(arr[k+1]<.36)arr[k+1]+=3.22;if(arr[k]>3)arr[k]=-3;}p.needsUpdate=true;}};
}
export function patchIntegratedFrost(root,aperture){
  const pane=new T.Vector4(aperture.x[0],aperture.z[0],aperture.x[1]-aperture.x[0],aperture.z[1]-aperture.z[0]);
  root.traverse(o=>{
    if(!o.isMesh||!String(tagged(o,'name')??o.name).startsWith('Window.Frost'))return;
    o.material=new T.ShaderMaterial({
      side:T.DoubleSide,transparent:true,depthWrite:false,
      uniforms:{pane:{value:pane}},
      vertexShader:'varying vec2 w;void main(){vec4 world=modelMatrix*vec4(position,1.);w=world.xy;gl_Position=projectionMatrix*viewMatrix*world;}',
      fragmentShader:`varying vec2 w;uniform vec4 pane;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        void main(){
          vec2 q=fract((w-pane.xy)/pane.zw*vec2(6.,4.));
          float edge=min(min(q.x,1.-q.x),min(q.y,1.-q.y));
          float jit=hash(floor(w*173.))*.065+hash(floor(w*43.))*.027;
          float frost=(1.-smoothstep(.0,.14,edge+jit))*.34;
          float crystal=step(.83,hash(floor(w*460.)))*frost*.38;
          vec3 rgb=mix(vec3(.56,.68,.83),vec3(.84,.9,.99),crystal*4.);
          gl_FragColor=vec4(rgb,frost+crystal);
        }`
    });
  });
}
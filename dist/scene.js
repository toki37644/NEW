import * as T from './vendor/three.module.js';
const canvas=document.querySelector('#scene'), status=document.querySelector('#status'), keys=document.querySelector('#keys');
let renderer;
try { renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'}); } catch(e){ document.documentElement.classList.add('unsupported');status.textContent='当前浏览器无法开启 3D，请在支持 WebGL 2 的浏览器打开。';throw e; }
const motion=matchMedia('(prefers-reduced-motion: reduce)');
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.45));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.27;
const scene=new T.Scene();scene.background=new T.Color('#121c22');scene.fog=new T.FogExp2('#132332',.023);
const camera=new T.PerspectiveCamera(34,1,.1,80);
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), C=(s)=>new T.Color(s);
let rndseed=14527;function random(){rndseed=(1664525*rndseed+1013904223)>>>0;return rndseed/4294967296;}
const rand=(a,b)=>a+(b-a)*random(), mix=(a,b,t)=>a+(b-a)*t;
const tm=new T.Object3D(), Y=V(0,1,0);
function patterned(w,h,draw,repeatX=1,repeatY=1){const can=document.createElement('canvas');can.width=w;can.height=h;const ctx=can.getContext('2d');draw(ctx,w,h);const tex=new T.CanvasTexture(can);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(repeatX,repeatY);tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return tex;}
const env=patterned(512,256,(g,w,h)=>{let c=g.createLinearGradient(0,0,0,h);c.addColorStop(0,'#384d68');c.addColorStop(.55,'#57504d');c.addColorStop(1,'#1b1715');g.fillStyle=c;g.fillRect(0,0,w,h);g.fillStyle='#e6b96f';g.fillRect(32,50,42,72);g.fillStyle='#95b7d3';g.fillRect(228,29,93,83);g.fillStyle='#f4e0ba';g.fillRect(403,62,21,28);});
env.mapping=T.EquirectangularReflectionMapping;const pmrem=new T.PMREMGenerator(renderer);const environ=pmrem.fromEquirectangular(env);scene.environment=environ.texture;scene.environmentIntensity=.65;env.dispose();pmrem.dispose();
const walnut=patterned(256,256,(g,w,h)=>{g.fillStyle='#77604a';g.fillRect(0,0,w,h);for(let j=0;j<500;j++){const y=rand(0,h),a=rand(.02,.21);g.strokeStyle=(j%3?'rgba(27,12,9,':'rgba(245,214,169,')+a+')';g.beginPath();g.moveTo(0,y);g.bezierCurveTo(95,y+rand(-11,11),160,y+rand(-10,10),w,y+rand(-7,7));g.stroke();}});
const plaster=patterned(256,256,(g,w,h)=>{g.fillStyle='#aaa18a';g.fillRect(0,0,w,h);for(let i=0;i<2500;i++){g.fillStyle=i%2?'rgba(47,36,26,.062)':'rgba(216,210,184,.075)';g.fillRect(rand(0,w),rand(0,h),rand(1,6),rand(1,6));}},4,3);
const weave=patterned(128,128,(g,w,h)=>{g.fillStyle='#8e6665';g.fillRect(0,0,w,h);for(let i=0;i<128;i+=2){g.fillStyle=i%4?'rgba(48,12,35,.23)':'rgba(246,164,127,.22)';g.fillRect(i,0,1,h);g.fillRect(0,i,w,1);}},10,10);
const m=(color,opts={})=>new T.MeshStandardMaterial({color,roughness:.79,...opts});
const wood=m('#74604c',{map:walnut,roughness:.6}), frame=m('#45312b',{map:walnut}), gold=m('#c49651',{metalness:.69,roughness:.3});
const wall=m('#50574e',{map:plaster,roughness:.96}), trim=m('#3f4840',{roughness:.72}), floorEdge=m('#3a2922',{map:walnut});
const geometries=new Map();
function box(w,h,d,mat,x=0,y=0,z=0,group=scene,shadow=true){
 const k=[w,h,d].join('x');let geo=geometries.get(k);if(!geo){geo=new T.BoxGeometry(w,h,d);geometries.set(k,geo);}
 return mesh(geo,mat,x,y,z,group,shadow);
}
function mesh(geo,mat,x,y,z,group=scene,shadow=true){let n=new T.Mesh(geo,mat);n.position.set(x,y,z);n.castShadow=shadow;n.receiveShadow=true;group.add(n);return n;}
function cylinder(rt,rb,h,mat,x,y,z,group=scene,segments=44){return mesh(new T.CylinderGeometry(rt,rb,h,segments),mat,x,y,z,group);}
const hemi=new T.HemisphereLight('#bed9f2','#9a644b',1.76);scene.add(hemi);
const moon=new T.DirectionalLight('#9fc3ff',1.35);moon.position.set(-5,6,-3.4);scene.add(moon);
const warm=new T.SpotLight('#ffd0a0',128,19,Math.PI/4,.72,2);warm.position.set(3.8,6.7,4.5);warm.target.position.set(-.32,2,-.27);warm.castShadow=true;warm.shadow.mapSize.set(1024,1024);warm.shadow.normalBias=.035;warm.shadow.bias=-.0003;warm.shadow.camera.near=.6;warm.shadow.camera.far=18;scene.add(warm,warm.target);
const fill=new T.DirectionalLight('#ffe3bb',.6);fill.position.set(1,4,10);scene.add(fill);
box(32,.18,21,floorEdge,0,-.105,.8);
const boards=new T.InstancedMesh(new T.BoxGeometry(.452,.033,2.79),m('#ffffff',{map:walnut,roughness:.62}),204);
for(let i=0;i<34;i++)for(let j=0;j<6;j++){
 const k=i*6+j;tm.position.set(i*.46-7.6,-.002,j*2.8-7.6+(i%3)*.73);tm.scale.setScalar(1);tm.rotation.set(0,(i+j)%2?Math.PI:0,0);tm.updateMatrix();
 boards.setMatrixAt(k,tm.matrix);boards.setColorAt(k,C('#8b634a').multiplyScalar(rand(.61,.91)));
}
boards.receiveShadow=true;scene.add(boards);
const wz=-3.38, wl=-5.55, wr=-2.05, wb=.96, wt=5.22;
box(21,wb,.2,wall,0,wb/2,wz);box(21,3.2,.20,wall,0,wt+1.6,wz);
box(8,wt-wb,.2,wall,wl-4,(wt+wb)/2,wz);box(12,wt-wb,.2,wall,wr+6,(wt+wb)/2,wz);
box(.20,9,10,wall,6.4,4.5,-.4);box(22,.21,.14,trim,0,.125,wz+.18);

const panels=m('#384943',{map:plaster,roughness:.89});
box(21,.88,.082,panels,0,.48,wz+.127,scene,false);
box(21,.068,.13,trim,0,.95,wz+.17,scene,false);
box(21,.029,.151,panels,0,.902,wz+.19,scene,false);
for(let i=-7;i<=7;i++){
 const x=i*1.43+.39;
 for(const z of [-.58,.58])box(.024,.57,.033,trim,x+z,.49,wz+.182,scene,false);
 for(const y of [.207,.772])box(1.16,.022,.031,trim,x,y,wz+.181,scene,false);
}
const fabric=m('#746e5d',{side:T.DoubleSide,roughness:.96});
function curtain(x,w,phase){
 const u=54,v=48,g=new T.PlaneGeometry(1,1,u,v),a=g.attributes.position;
 for(let k=0;k<a.count;k++){
   const sx=a.getX(k)+.5,sy=.5-a.getY(k), width=w*(.73+.19*sy+sy**5*.27);
   a.setXYZ(k,x+(sx-.5)*width+.078*Math.sin(sy*Math.PI), 5.56-sy*5.48+.045*Math.cos(sx*40+phase)*sy**8,
     wz+.38+Math.cos(sx*10*Math.PI+phase+sy*1.8)*(.047+.071*sy)+.03*Math.sin(sy*8+sx*3));
 }
 g.computeVertexNormals(); mesh(g,fabric,0,0,0,scene);
}
curtain(wl-.10,.55,.84);curtain(wr+.51,.42,2.2);

const jamb=frame;
for(const x of [wl,wl+(wr-wl)/2,wr])box(.135,wt-wb+.27,.26,jamb,x,(wb+wt)/2,wz+.05);
for(const y of [wb,wb+1.45,wb+2.88,wt])box(wr-wl+.14,.13,.25,jamb,(wl+wr)/2,y,wz+.05);
box(wr-wl+.37,.124,.34,wood,(wl+wr)/2,wb-.061,wz+.174);
const skyTexture=patterned(256,256,(g,w,h)=>{let q=g.createLinearGradient(0,0,0,h);q.addColorStop(0,'#101c37');q.addColorStop(.62,'#3a5777');q.addColorStop(1,'#72889b');g.fillStyle=q;g.fillRect(0,0,w,h);});
const sky=mesh(new T.PlaneGeometry(18,10),new T.MeshBasicMaterial({map:skyTexture,fog:false}),-4.7,3.4,-13.7,scene,false);
const hill=m('#889dac',{roughness:1});box(18,.12,10,hill,-3.1,.16,-9.17,scene,false);
const houseMat=m('#283747'),roofMat=m('#7189a1'), lit=new T.MeshBasicMaterial({color:'#dfb27b'});
for(let j=0;j<7;j++){
 const x=-8.9+j*1.36,z=-8.5+(j%2)*.97,y=rand(1.05,1.99);
 box(1.04,y,1.07,houseMat,x,y/2+.13,z);const roof=mesh(new T.ConeGeometry(.84,.57,4),roofMat,x,y+.39,z,scene,false);roof.rotation.y=Math.PI/4;
 for(let wx of [-.22,.22])for(let wy of [.5,.91])if(random()>.43)box(.12,.20,.012,lit,x+wx,y*wy,z+.541,scene,false);
}
const snowGeo=new T.BufferGeometry(), snowData=new Float32Array(500*3);for(let i=0;i<500;i++){snowData[i*3]=rand(-10,0);snowData[i*3+1]=rand(-.2,7);snowData[i*3+2]=rand(-11,-3.72);}snowGeo.setAttribute('position',new T.BufferAttribute(snowData,3));
const snow= new T.Points(snowGeo,new T.PointsMaterial({color:'#d2e7f8',size:.027,transparent:true,opacity:.76}));scene.add(snow);
// rug, handwoven edge and inlaid repeat
const carpetMat=m('#412137',{map:weave,roughness:.98});
const rug=cylinder(3.02,3.02,.027,carpetMat,-.16,.007,.45,scene,92);rug.scale.z=.79;rug.castShadow=false;
for(const [rad,color] of [[2.82,'#ad7350'],[2.88,'#4b272b'],[2.93,'#834c3c']]){
 const r=mesh(new T.TorusGeometry(rad,.012,6,130),m(color),-.16,.025,.45,scene,false);r.rotation.x=Math.PI/2;r.scale.y=.79;
}
const yu=new T.InstancedMesh(new T.CylinderGeometry(.007,.009,1,4),m('#8c6356'),174);
for(let i=0;i<174;i++){let a=i/174*Math.PI*2;tm.position.set(-.16+Math.cos(a)*3.04,.025,.45+Math.sin(a)*2.41);tm.scale.set(1,rand(.068,.12),1);tm.quaternion.setFromUnitVectors(Y,V(Math.cos(a),0,Math.sin(a)).normalize());tm.updateMatrix();yu.setMatrixAt(i,tm.matrix);}scene.add(yu);
// a tall linen lamp on the right; a practical warm local source
const lx=3.53,lz=-1.73;
cylinder(.29,.33,.09,frame,lx,.07,lz);cylinder(.047,.055,2.53,gold,lx,1.36,lz);cylinder(.045,.067,.21,gold,lx,2.72,lz);
const shade=m('#bc8f69',{side:T.DoubleSide,emissive:'#f09b54',emissiveIntensity:.31,roughness:.85});
const sh=mesh(new T.CylinderGeometry(.315,.55,.68,56,1,true),shade,lx,3.05,lz);
for(const [y,r] of [[2.716,.549],[3.388,.317]]){
 const ring=mesh(new T.TorusGeometry(r,.012,6,56),m('#b59370'),lx,y,lz);ring.rotation.x=Math.PI/2;
}
const lamp=new T.PointLight('#ffc080',17,6,2);lamp.position.set(lx,2.98,lz);scene.add(lamp);
const lampspill=new T.PointLight('#ffb76d',5.2,5,2);lampspill.position.set(lx,2.18,lz+.16);scene.add(lampspill);
// real fir: tapered main limbs, outward shoots, and individually lit needles
const tree=new T.Group();tree.position.set(-.37,0,-.40);scene.add(tree);
const bark=m('#413327',{map:walnut,roughness:1});
cylinder(.035,.112,4.68,bark,0,2.62,0,tree,11);
const planter=m('#67554c',{roughness:.75,metalness:.31});cylinder(.47,.36,.42,planter,0,.255,0,tree,72);cylinder(.472,.477,.055,m('#9c7660',{metalness:.39}),0,.47,0,tree,72);cylinder(.45,.45,.012,m('#292b21'),0,.499,0,tree,64);
const boughs=[],needleData=[], palettes=['#142e26','#203e2d','#244832','#31523b','#396044','#1a3529'].map(C);
const addNeedle=(start,tip,tone,w)=>{needleData.push([start,tip,tone,w]);};
const addBough=(start,tip,thick)=>boughs.push([start,tip,thick]);
function sprig(o,f,size,spread,tone){
 let axis=f.clone().normalize(), side=V().crossVectors(axis,Math.abs(axis.y)>.89?V(1,0,0):Y).normalize(), u=V().crossVectors(axis,side).normalize();
 for(let k=0;k<9;k++){
   const t=(k+rand(0,.64))/10, a=k*2.3999+rand(-.45,.45), sep=spread*(1-.47*t)*rand(.65,1.17);
   const stem=o.clone().addScaledVector(axis,t*size), tip=stem.clone().addScaledVector(axis,(.14-.038*t)*rand(.72,1.35)).addScaledVector(side,Math.cos(a)*sep).addScaledVector(u,Math.sin(a)*sep);
   addNeedle(stem,tip,(tone+k%3*rand(-.12,.09)),rand(.0035,.008));
 }
}
for(let layer=0;layer<21;layer++){
 const t=layer/21, y=.69+4.05*t, radius=(1.66*(1-t)**.84+.022)*(1+.095*Math.cos(layer*1.7));
 const count=Math.round(mix(11,6,t)); 
 for(let j=0;j<count;j++){
  const theta=j/count*Math.PI*2+layer*2.4+rand(-.24,.22), d=V(Math.cos(theta),0,Math.sin(theta)), side=V(-d.z,0,d.x);
  const lg=radius*rand(.73,1.10), h=y+rand(-.092,.099), dip=rand(.045,.21)*(1-t*.55), lift=rand(.009,.26)*(1-t*.61);
  const p=(v)=>d.clone().multiplyScalar(lg*v).add(V(0,h-dip*Math.sin(Math.PI*v)+v*v*lift,0)).addScaledVector(side,.072*Math.sin(v*3+theta)*v);
  for(let k=0;k<5;k++)addBough(p(k/5),p((k+1)/5),(.026*(1-k*.17))*(.45+lg*.55));
  for(let k=2;k<=10;k++){
    const q=k/11;
    for(let hand of [-1,1]){
      const origin=p(q+rand(-.021,.020));
      const shoot=d.clone().multiplyScalar(rand(.52,.97)).addScaledVector(side,hand*rand(.51,1.2)).add(V(0,rand(.045,.49),0)).normalize();
      let len=(.14+.28*(1-q))*rand(.61,1.25)*(.57+.45*lg);
      const end=origin.clone().addScaledVector(shoot,len);
      addBough(origin,end,.005*mix(1.2,.48,t));
      sprig(origin,shoot,len,rand(.043,.09)*(.78+.3*lg),rand(.17,.82));
      if(q<.64 && k%2===0){const o=origin.clone().lerp(end,.52), f2=shoot.clone().add(V(0,.58,0)).addScaledVector(d,.24);sprig(o,f2,len*.69,.052,rand(.26,.89));}
    }
    sprig(p(q),d.clone().add(V(0,.22,0)),lg*.132+.041,.064,rand(.27,.83));
  }
 }
}
for(let i=0;i<26;i++){const a=i*2.3999,t=i/26; sprig(V(0,4.60+t*.45,0),V(Math.cos(a)*.41,1,Math.sin(a)*.41),.12,.057*(1-.64*t),rand(.18,.85));}
const branches=new T.InstancedMesh(new T.CylinderGeometry(.40,1,1,5),bark,boughs.length);
const needles=new T.InstancedMesh(new T.ConeGeometry(1,1,3),m('#fcfff0',{roughness:.94}),needleData.length);
function longMatrix(a,b,w){const vec=V().subVectors(b,a);tm.position.copy(a).lerp(b,.5);tm.scale.set(w,vec.length(),w);tm.quaternion.setFromUnitVectors(Y,vec.normalize());tm.updateMatrix();}
boughs.forEach(([a,b,w],i)=>{longMatrix(a,b,w);branches.setMatrixAt(i,tm.matrix);});tree.add(branches);
needleData.forEach(([a,b,t,w],i)=>{longMatrix(a,b,w);needles.setMatrixAt(i,tm.matrix);let shade=palettes[Math.min(5,Math.floor(Math.max(0,t)*6))].clone().multiplyScalar(rand(.76,1.46));needles.setColorAt(i,shade);});
needles.castShadow=true;needles.receiveShadow=true;tree.add(needles);branches.castShadow=true;

// ornament workbench: three real objects in a shallow walnut dish
const tray=new T.Group();tray.position.set(-.07,.205,1.48);tray.rotation.y=.17;scene.add(tray);
const lip=m('#6c4c3b',{map:walnut,roughness:.53});
function lathe(points,mat,g=scene){return mesh(new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),64),mat,0,0,0,g);}
const dish=lathe([[0,.015],[.68,.015],[.90,.065],[1.03,.132],[1.078,.195],[1.062,.226],[1.039,.22],[.997,.169],[.927,.108],[.73,.068],[0,.063]],lip,tray);dish.scale.z=.50;
const liner=cylinder(.91,.91,.023,m('#452a29',{map:weave,roughness:.93}),0,.094,0,tray,64);liner.scale.z=.46;liner.castShadow=false;
const dishBase=cylinder(.57,.62,.09,frame,0,-.03,0,tray,64);dishBase.scale.z=.64;
const holdBase=cylinder(.39,.49,.165,m('#3c2822',{map:walnut,roughness:.68}),0,-.127,0,tray,64);holdBase.scale.z=.81;
const rim=mesh(new T.TorusGeometry(1.04,.009,6,108),gold,0,.214,0,tray,false);rim.rotation.x=Math.PI/2;rim.scale.y=.5;
const ornaments=[], picks=[];
const invisible=new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false});
const starMat=m('#e9be75',{metalness:.72,roughness:.29}), redBall=m('#7e2637',{metalness:.55,roughness:.19}),
 glass=m('#638b98',{metalness:.48,roughness:.19}), dullGold=m('#be9862',{metalness:.66,roughness:.34});
function tor(r,w,mat,x,y,z,g){return mesh(new T.TorusGeometry(r,w,9,46),mat,x,y,z,g);}
function buildStar(g){
 const s=new T.Shape();
 for(let i=0;i<10;i++){
  let a=Math.PI/2+i*Math.PI/5,r=i%2?.115:.232,x=Math.cos(a)*r,y=Math.sin(a)*r;
  if(i===0)s.moveTo(x,y);else s.lineTo(x,y);
 }
 s.closePath(); const ext=new T.ExtrudeGeometry(s,{depth:.041,bevelEnabled:true,bevelThickness:.017,bevelSize:.018,bevelSegments:3,steps:1});
 ext.translate(0,0,-.018);mesh(ext,starMat,0,0,0,g);
 tor(.044,.007,gold,0,.269,0,g);
 for(let k=0;k<5;k++){const a=Math.PI/2+k*Math.PI*2/5;const fine=mesh(new T.CylinderGeometry(.003,.003,.204,5),dullGold,Math.cos(a)*.103,Math.sin(a)*.103,.043,g,false);fine.rotation.z=a-Math.PI/2;}
}
function buildBall(g){
 mesh(new T.SphereGeometry(.179,38,24),redBall,0,-.022,0,g);
 cylinder(.055,.047,.053,dullGold,0,.16,0,g,18);tor(.029,.006,gold,0,.210,0,g);
 for(let k=0;k<3;k++){
  const y=-.082+k*.053,r=Math.sqrt(.18**2-(y+.016)**2);
  let t=tor(r,.003,dullGold,0,y,0,g);t.rotation.x=Math.PI/2;
 }
}
function buildBell(g){
 const bell=lathe([[.023,.153],[.08,.135],[.124,.091],[.133,.023],[.138,-.066],[.177,-.108],[.178,-.132],[.168,-.132],[.141,-.106],[.116,-.059],[.109,.025],[.089,.091],[.018,.118]],glass,g);
 const edge=tor(.172,.009,dullGold,0,-.122,0,g);edge.rotation.x=Math.PI/2;tor(.034,.006,gold,0,.190,0,g);
 for(let k=0;k<9;k++){const a=k*Math.PI/6; const p=[];for(let j=0;j<=8;j++){const h=mix(-.114,.118,j/8),r=h<-.068?mix(.177,.139,(h+.114)/.046):mix(.139,.111,(h+.068)/.186);p.push(V(r*Math.cos(a),h,r*Math.sin(a)));}mesh(new T.TubeGeometry(new T.CatmullRomCurve3(p),8,.0019,4,false),dullGold,0,0,0,g,false);}
 mesh(new T.SphereGeometry(.032,16,12),dullGold,0,-.146,0,g,false);
}
const plans=[
 ['金色纸星星',buildStar,V(.01,.463,1.49),V(tree.position.x+.06,4.48,tree.position.z+.44),.58,-.17],
 ['红色玻璃球',buildBall,V(-.62,.455,1.40),V(tree.position.x-.32,2.84,tree.position.z+1.02),.48,.11],
 ['蓝色铃铛',buildBell,V(.55,.45,1.54),V(tree.position.x+.82,2.08,tree.position.z+1.10),.49,-.28],
];
const haloTex=patterned(96,96,(g,w,h)=>{const q=g.createRadialGradient(w/2,h/2,1,w/2,h/2,w/2);q.addColorStop(0,'rgba(255,223,147,.86)');q.addColorStop(.105,'rgba(255,200,100,.48)');q.addColorStop(.25,'rgba(250,181,71,.16)');q.addColorStop(1,'rgba(249,139,33,0)');g.fillStyle=q;g.fillRect(0,0,w,h);});
function halo(g,size,opacity){const c=new T.Sprite(new T.SpriteMaterial({map:haloTex,transparent:true,depthWrite:false,opacity,blending:T.AdditiveBlending,toneMapped:false}));c.scale.set(size,size,1);g.add(c);return c;}
const guide=halo(scene,.60,.34);guide.position.copy(plans[0][2]).add(V(0,.075,.09));
const ornamentLight=new T.PointLight('#ffc984',4.2,2.8,2);ornamentLight.position.set(.11,.91,2.15);scene.add(ornamentLight);
plans.forEach(([name,make,base,dest,tilt,roll],i)=>{
 const g=new T.Group();scene.add(g);g.position.copy(base);g.rotation.set(tilt,.20,roll);
 make(g);const hit=mesh(new T.SphereGeometry(.31,14,10),invisible,0,0,0,g,false);hit.userData.orn=i;picks.push(hit);
 const button=document.createElement('button');button.type='button';button.textContent='挂上'+name;button.setAttribute('aria-pressed','false');keys.append(button);
 button.addEventListener('click',()=>toggle(i));
 ornaments.push({g,base,dest,tilt,roll,name,button,on:false,anim:null});
});
const strand=[];const lampMesh=new T.SphereGeometry(.020,9,7);const wire=m('#263127',{roughness:.93});
function garlandPos(h,theta){const r=1.66*(1-h)**.84+.045 + .08*Math.cos(h*34);return V(Math.sin(theta)*r,.83+h*3.95,Math.cos(theta)*r);}
for(let l=0;l<5;l++){
 const h0=.10+l*.158,h1=h0+.132, twist=l*1.81;
 const pts=[];
 for(let k=0;k<=64;k++){const a=k/64;pts.push(garlandPos(mix(h0,h1,a),a*Math.PI*2+twist));}
 mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),64,.0068,4,false),wire,0,0,0,tree,false);
 for(let k=0;k<18;k++){
  const t=k/18,h=mix(h0,h1,t),pt=garlandPos(h,t*Math.PI*2+twist);
  const b=new T.Group();b.position.copy(pt);tree.add(b);
  const mat=m('#2c382b',{emissive:'#ffb651',emissiveIntensity:.045,roughness:.68});
  mesh(lampMesh,mat,0,0,0,b,false);
  const aura=halo(b,.21,0);aura.position.z=.028;
  strand.push({mat,aura,l,h,onAt:-1,start:(k+3*l)%13===0});
 }
}
const treeFill=new T.PointLight('#ffbd71',0,7,2);treeFill.position.set(-.19,2.30,1.35);scene.add(treeFill);
let globalT=0, lastTime=0, visible=true;
function toggle(i,start){
 const o=ornaments[i], on=!o.on; o.on=on;
 o.anim={start:start??o.g.position.clone(),end:(on?o.dest:o.base).clone(),at:globalT,duration:motion.matches?1:(on?820:610)};
 let total=ornaments.filter(x=>x.on).length;
 o.button.setAttribute('aria-pressed',String(on));o.button.textContent=(on?'取下':'挂上')+o.name;
 status.textContent=total?'已挂上 '+total+' 枚挂饰。':'挂饰已放回托盘。';
 for(const s of strand){
  const group=Math.min(2,Math.floor((1-s.h)*3.15));
  if(group===i)s.onAt=on?globalT+(motion.matches?0:330+(1-s.h)*560):-1;
 }
}
const look=V(.06,2.43,-.23), camBase=V(3.05,2.97,10.8);
let target=V(), camN=V(), pan=0, pointer=null, dragPlane=new T.Plane(), ray=new T.Raycaster(), unprojected=V(), flat=V();
function fit(){
 const w=innerWidth,h=innerHeight;
 renderer.setPixelRatio(Math.min(devicePixelRatio, 1.45, Math.sqrt(750000/(w*h)))); renderer.setSize(w,h,false); camera.aspect=w/h;
 const mobile=w/h<.73;camera.fov=mobile?35:34;
 camBase.set(mobile?1.05:2.62,mobile?2.90:3.10,mobile?11.20:10.75);
 look.set(mobile?-.12:.17,mobile?2.53:2.47,-.25);
 camera.updateProjectionMatrix();
 delete document.documentElement.dataset.rendered;
}
addEventListener('resize',fit);fit();
function cast(e){
 const r=canvas.getBoundingClientRect();ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);
}
function pick(e){cast(e);const res=ray.intersectObjects(picks,false);return res.length?res[0].object.userData.orn:null;}
canvas.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0)return;
 const i=pick(e);pointer={id:e.pointerId,i,x:e.clientX,y:e.clientY,pan,moved:false};
 canvas.setPointerCapture(e.pointerId);
 if(i!==null){
  ornaments[i].anim=null;
  camN.copy(camera.getWorldDirection(V()));dragPlane.setFromNormalAndCoplanarPoint(camN,ornaments[i].g.position);
 }
 canvas.classList.add('grab');
});
canvas.addEventListener('pointermove',e=>{
 if(pointer?.id!==e.pointerId){if(e.pointerType==='mouse')canvas.classList.toggle('point',pick(e)!==null);return;}
 const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;if(Math.hypot(dx,dy)>8)pointer.moved=true;
 if(!pointer.moved)return;
 if(pointer.i===null){pan=Math.max(-1.31,Math.min(1.31,pointer.pan+dx*.0066));return;}
 if(!ornaments[pointer.i].on){cast(e);if(ray.ray.intersectPlane(dragPlane,unprojected)){ornaments[pointer.i].g.position.copy(unprojected);}}
});
function pointerEnd(e,cancelled){
 if(pointer?.id!==e.pointerId)return;
 const {i,moved}=pointer;pointer=null;canvas.classList.remove('grab');
 if(i===null)return;
 const o=ornaments[i];
 if(!cancelled&&(!moved||(o.g.position.y>1.05&&o.g.position.y<5.4&&Math.abs(o.g.position.x-tree.position.x)<2.35))) toggle(i);
 else o.anim={start:o.g.position.clone(),end:(o.on?o.dest:o.base).clone(),at:globalT,duration:420};
}
canvas.addEventListener('pointerup',e=>pointerEnd(e,false));canvas.addEventListener('pointercancel',e=>pointerEnd(e,true));
function tick(ms){
 if(document.body.classList.contains('outside')&&!document.body.classList.contains('inside')&&document.documentElement.dataset.rendered)return;
 if(ms-lastTime<(pointer||ornaments.some(o=>o.anim)?28:51))return;
 globalT=ms;const dt=Math.min(.07,(ms-lastTime)/1e3||.016);lastTime=ms;
 const relax=1-Math.pow(.003,dt);
 const pos=camBase.clone();pos.x+=pan;pos.z-=Math.abs(pan)*.15;
 camera.position.lerp(pos,motion.matches?1:relax);
 if(camera.position.length()<3)camera.position.copy(pos);
 camera.lookAt(look);
 const litCount=ornaments.filter(x=>x.on).length;
 guide.material.opacity=ornaments[0].on?0:(motion.matches?.25:.19+.14*Math.pow(.5+.5*Math.sin(ms*.00245),3));
 treeFill.intensity=mix(treeFill.intensity,litCount*1.4,relax);
 for(const [i,o] of ornaments.entries()){
  if(o.anim){const t=Math.min(1,(ms-o.anim.at)/o.anim.duration),s=t*t*(3-2*t);o.g.position.copy(o.anim.start).lerp(o.anim.end,s);if(!motion.matches&&o.on)o.g.position.z+=Math.sin(Math.PI*t)*.45;if(t>=1)o.anim=null;}
  const targetX=o.on?(motion.matches?0:Math.sin(ms*.0015+i)*.021):o.tilt;
  o.g.rotation.x=mix(o.g.rotation.x,targetX,relax);
  o.g.rotation.z=mix(o.g.rotation.z,o.on?(motion.matches?0:Math.sin(ms*.002+i)*.035):o.roll,relax);
  o.g.rotation.y=mix(o.g.rotation.y,.08+(o.on?-.16:.12),relax);
  const s=o.on?.83:1;o.g.scale.setScalar(mix(o.g.scale.x,s,relax));
 }
 for(const s of strand){
  const val=s.onAt<0?(s.start?.24:0):Math.min(1,Math.max(0,(ms-s.onAt)/340));
  const dim=motion.matches?1:.94+.06*Math.sin(ms*.003+s.h*41);
  s.mat.emissiveIntensity=.014+val*5.0*dim;s.aura.material.opacity=val*.74*dim;s.aura.scale.setScalar(.16+.04*val);
 }
 if(!motion.matches){
  for(let i=0;i<500;i++){const k=i*3;snowData[k+1]-=dt*(.14+i%11*.017);snowData[k]+=.042*dt;if(snowData[k+1]<-.2)snowData[k+1]=7;if(snowData[k]>0)snowData[k]=-10;}
  snowGeo.attributes.position.needsUpdate=true;
 }
 renderer.render(scene,camera);
 if(!document.documentElement.dataset.rendered){
  document.documentElement.dataset.rendered='true';
  if(document.body.classList.contains('outside'))window.dispatchEvent(new Event('treeframe'));
 }
}
camera.position.copy(camBase);camera.lookAt(look);
renderer.setAnimationLoop(tick);


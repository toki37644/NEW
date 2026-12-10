import * as T from 'three';

const clamp=(x)=>Math.max(0,Math.min(1,x));
const smooth=(x)=>{x=clamp(x);return x*x*(3-2*x);};
const vec=(x,y,z)=>new T.Vector3(x,y,z);
function material(color,roughness=.55,metalness=.12){return new T.MeshStandardMaterial({color,roughness,metalness});}
function block(parent,w,h,d,x,y,z,mat,r=0){
  let g;
  if(r){const X=w/2-r,Y=h/2-r,q=new T.Shape();
    q.moveTo(-X,-Y-r);q.lineTo(X,-Y-r);q.quadraticCurveTo(X+r,-Y-r,X+r,-Y);
    q.lineTo(X+r,Y);q.quadraticCurveTo(X+r,Y+r,X,Y+r);q.lineTo(-X,Y+r);
    q.quadraticCurveTo(-X-r,Y+r,-X-r,Y);q.lineTo(-X-r,-Y);q.quadraticCurveTo(-X-r,-Y-r,-X,-Y-r);
    g=new T.ExtrudeGeometry(q,{depth:d,bevelEnabled:false,curveSegments:5});g.translate(0,0,-d/2);
  }else g=new T.BoxGeometry(w,h,d);
  const m=new T.Mesh(g,mat);m.position.set(x,y,z);parent.add(m);return m;
}
function wheel(parent,x,y,z,r,mat,segments=24){
  const m=new T.Mesh(new T.CylinderGeometry(r,r,.0018,segments),mat);
  m.rotation.x=Math.PI/2;m.position.set(x,y,z);parent.add(m);return m;
}
function canvasTexture(w,h,paint){
  const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');
  paint?.(ctx,c);const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;return {c,ctx,map};
}
function label(parent,w,h,x,y,z,text,bright=false){
  const {map}=canvasTexture(384,62,(g)=>{g.font='600 30px sans-serif';g.textBaseline='middle';
    g.fillStyle=bright?'#f3dfb4':'#b5a996';g.fillText(text,8,33);});
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  m.position.set(x,y,z);parent.add(m);
}
function pine(g,x,y,w,h,c){
  g.fillStyle=c;
  for(let i=0;i<5;i++){g.beginPath();g.moveTo(x,y-h+i*h*.16);g.lineTo(x-w*(.48+i*.13),y-h*.54+i*h*.135);g.quadraticCurveTo(x,y-h*.44+i*h*.14,x+w*(.48+i*.13),y-h*.54+i*h*.135);g.closePath();g.fill();}
}
function sample(g,w,h,i){
  const names=['Snowfall','Tree lights','Warm window'];
  const series=[['#13283f','#4b7182','#d7d8cf'],['#241929','#4f302a','#927049'],['#162f4b','#566c84','#d9d4bf']];
  const [a,b,c]=series[i], random=(n)=>.5+.5*Math.sin(n*72.022+i*9); 
  const sky=g.createLinearGradient(0,0,0,h);sky.addColorStop(0,a);sky.addColorStop(.63,b);sky.addColorStop(1,c);
  g.fillStyle=sky;g.fillRect(0,0,w,h);
  if(i!==1){
    g.fillStyle=i===0?'#bdcad0':'#c4bfab';g.beginPath();g.moveTo(0,h*.77);g.bezierCurveTo(w*.25,h*.59,w*.75,h*.92,w,h*.69);g.lineTo(w,h);g.lineTo(0,h);g.fill();
    for(let n=0;n<12;n++)pine(g,n*w*.087,h*(.80+random(n)*.08),w*(.043+random(n)*.04),h*(.20+random(n)*.29),n%2?'#1d3440':'#29414c');
    g.fillStyle='#49322b';g.fillRect(w*.40,h*.46,w*.32,h*.30);g.fillStyle='#27252f';g.beginPath();g.moveTo(w*.365,h*.49);g.lineTo(w*.56,h*.306);g.lineTo(w*.76,h*.48);g.closePath();g.fill();
    g.fillStyle='#ddd6c8';g.beginPath();g.moveTo(w*.364,h*.478);g.lineTo(w*.558,h*.296);g.lineTo(w*.759,h*.466);g.lineTo(w*.733,h*.484);g.lineTo(w*.555,h*.336);g.lineTo(w*.389,h*.494);g.fill();
    for(const x of [w*.435,w*.60]){g.fillStyle='#886240';g.fillRect(x-3,h*.515,w*.081+6,h*.12+6);g.fillStyle='#fac787';g.fillRect(x,h*.522,w*.081,h*.12);g.fillStyle='#81522d';g.fillRect(x+w*.038,h*.521,3,h*.124);g.fillRect(x,h*.579,w*.081,3);}
  }else{
    pine(g,w*.50,h*.90,w*.27,h*.76,'#1e382d');
    for(let n=0;n<60;n++){const y=h*(.24+random(n)*.59),x=w*.50+(random(n+39)-.5)*w*.59*((y-h*.18)/(h*.72));
      g.fillStyle=['#ffd880','#ec9974','#f8e5b2'][n%3];g.shadowColor=g.fillStyle;g.shadowBlur=10;g.beginPath();g.arc(x,y,.7+random(n+2)*3,0,Math.PI*2);g.fill();}
    g.shadowBlur=0;g.fillStyle='#fff3b3';g.beginPath();for(let k=0;k<10;k++){const t=k*Math.PI/5-Math.PI/2,r=k%2?6:18;const x=w*.5+Math.cos(t)*r,y=h*.14+Math.sin(t)*r;k?g.lineTo(x,y):g.moveTo(x,y);}g.fill();
  }
  if(i!==1)for(let n=0;n<126;n++){g.fillStyle='rgba(240,237,218,'+(.15+random(n)*.65)+')';g.beginPath();g.arc(random(n+3)*w,random(n+1)*h,.6+random(n+4)*2,0,Math.PI*2);g.fill();}
  g.fillStyle='rgba(250,232,197,.55)';g.font='13px monospace';g.fillText(names[i].toUpperCase(),26,h-25);
}
function fitted(g,im,w,h){
  const r=Math.min(w/im.width,h/im.height),x=(w-im.width*r)/2,y=(h-im.height*r)/2;
  g.fillStyle='#100d12';g.fillRect(0,0,w,h);g.drawImage(im,x,y,im.width*r,im.height*r);
}
function viewRay(canvas,camera,ray,x,y){
  const r=canvas.getBoundingClientRect();ray.setFromCamera(new T.Vector2((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1),camera);
}
export function createTapeTV({root,scene,camera,canvas,frame,reducedMotion=()=>false}){
  let tv=null;root.traverse(o=>{if(o.isMesh&&(o.userData.name==='CRT.Asset.Wooden'||o.name==='CRTAssetWooden'||o.name==='CRT.Asset.Wooden'))tv=o;});if(!tv)return null;
  const body=material(0x25231f,.43,.42), trim=material(0x51483e,.38,.61), shadow=material(0x0c0a09,.72,.02), keys=material(0x9f9180,.46,.36), shell=material(0x292124,.57,.24), paper=material(0xbca478,.89,.02);
  const deck=new T.Group();deck.name='VHS | deck above CRT';tv.add(deck);deck.position.set(-.037,.480,.002);
  block(deck,.390,.059,.267,0,0,-.009,body,.008);
  block(deck,.385,.015,.263,0,.026,-.009,trim,.006);
  const face=block(deck,.387,.056,.008,0,.001,.128,body,.006);
  block(deck,.225,.022,.002,-.049,.008,.133,trim,.004);
  const flap=block(deck,.210,.015,.003,-.049,.008,.134,shadow,.003);
  block(deck,.079,.016,.002,.132,.008,.133,shadow,.003);
  const {map:statusMap,ctx:ledCtx,c:ledCanvas}=canvasTexture(180,42);
  const led=new T.Mesh(new T.PlaneGeometry(.063,.0118),new T.MeshBasicMaterial({map:statusMap,toneMapped:false}));
  led.position.set(.131,.009,.1345);deck.add(led);
  for(let i=0;i<5;i++)block(deck,.009,.006,.004,.100+i*.014,-.009,.134,keys,.002);
  block(deck,.019,.011,.004,-.154,-.011,.134,keys,.002);
  label(deck,.110,.012,-.100,-.012,.136,'VHS   /   MEMORY');
  for(let i=0;i<8;i++)block(deck,.0023,.001,.083,.070+i*.008,.034,-.038,shadow);
  const tape=new T.Group();tape.name='VHS | year cassette';tv.add(tape);
  const grip=block(tape,.182,.014,.098,0,0,0,shell,.006);
  block(tape,.177,.010,.022,0,.0005,.041,shadow,.003);
  block(tape,.101,.0013,.045,0,.008,-.007,paper,.003);
  const glass=material(0x57463d,.32,.31);
  for(const x of [-.049,.049]){
    const m=wheel(tape,x,.008,.001,.018,glass);m.rotateX(-Math.PI/2);
    const c=wheel(tape,x,.0097,.001,.010,keys);c.rotateX(-Math.PI/2);
    const hub=wheel(tape,x,.011,.001,.0035,shadow);hub.rotateX(-Math.PI/2);
  }
  block(tape,.069,.005,.001,0,.002,.0523,paper,.0015);
  const sticker=new T.Group();sticker.rotation.x=-Math.PI/2;sticker.position.y=.009;sticker.position.z=-.006;tape.add(sticker);
  label(sticker,.095,.018,0,0,0,'WINTER   /   01',true);
  const resting=vec(.111,.521,.106), held=vec(-.085,.593,.267), near=vec(-.086,.488,.212), loaded=vec(-.086,.488,.077);
  tape.position.copy(resting);tape.rotation.y=-.19;
  const {c,ctx:g,map}=canvasTexture(512,384);
  const screenMat=new T.MeshBasicMaterial({map,toneMapped:false,transparent:true,alphaTest:.16});
  const screenGeo=new T.PlaneGeometry(.358,.286,16,12);
  const attr=screenGeo.attributes.position;
  for(let i=0;i<attr.count;i++){const u=attr.getX(i)/.179,v=attr.getY(i)/.143;attr.setZ(i,.011*(1-Math.min(1,(u*u+v*v)/2)));}
  const glassScreen=new T.Mesh(screenGeo,screenMat);
  glassScreen.position.set(-.066,.271,.191);glassScreen.name='CRT | VHS slideshow in glass';tv.add(glassScreen);glassScreen.visible=false;
  const ray=new T.Raycaster();
  const scratch=document.createElement('canvas');scratch.width=c.width;scratch.height=c.height;const sg=scratch.getContext('2d');
  let photos=[],phase='idle',anim=null,clock=0,index=0,lastStep=-1,timeOrigin=0,lastSeen='outside',pending=false;
  function leds(str){
    ledCtx.fillStyle='#191611';ledCtx.fillRect(0,0,ledCanvas.width,ledCanvas.height);
    ledCtx.fillStyle=str==='PLAY'?'#f2b669':'#ab7345';ledCtx.font='bold 28px monospace';ledCtx.textBaseline='middle';ledCtx.fillText(str,8,22);statusMap.needsUpdate=true;
  }
  leds('00:00');
  function draw(n){
    const w=c.width,h=c.height;const im=photos[n%photos.length];
    if(im)fitted(sg,im,w,h);else sample(sg,w,h,n%3);
    g.clearRect(0,0,w,h);
    g.save();g.beginPath();g.roundRect(0,0,w,h,27);g.clip();g.drawImage(scratch,0,0);
    g.fillStyle='rgba(12,8,12,.15)';for(let y=1;y<h;y+=4)g.fillRect(0,y,w,1);
    const rim=g.createRadialGradient(w*.48,h*.45,80,w*.5,h*.5,295);rim.addColorStop(0,'rgba(12,8,12,0)');rim.addColorStop(.83,'rgba(12,8,12,.13)');rim.addColorStop(1,'rgba(12,8,12,.64)');g.fillStyle=rim;g.fillRect(0,0,w,h);g.restore();map.needsUpdate=true;
  }
  const changed=()=>canvas.dispatchEvent(new CustomEvent('tape-tv-change',{bubbles:true,detail:{phase,photos:photos.length}}));
  function action(to,points,angles,duration,end){
    anim={start:clock,points,angles,duration:reducedMotion()?.01:duration,end};
    phase=to;changed();frame?.();
  }
  function activate(role){
    if(role!=='tape-cassette'&&role!=='tape-deck')return false;
    if(anim)return true;
    if(role==='tape-cassette'&&phase==='idle'){
      action('lifting',[resting,vec(.102,.596,.137),held],[-.19,-.10,0],.49,()=>{phase='held';});
    }else if(role==='tape-deck'&&phase==='held'){
      leds('LOAD');
      action('inserting',[held,near,loaded],[0,0,0],.64,()=>{
        tape.visible=false;phase='playing';timeOrigin=clock;index=0;lastStep=0;draw(0);glassScreen.visible=true;leds('PLAY');
      });
    }else if(role==='tape-deck'&&phase==='playing'){
      tape.visible=true;glassScreen.visible=false;leds('EJECT');
      action('ejecting',[loaded,near,resting],[0,0,-.19],.57,()=>{phase='idle';leds('00:00');});
    }else if(role==='tape-cassette'&&phase==='held'){
      action('returning',[held,vec(.102,.596,.137),resting],[0,-.10,-.19],.39,()=>{phase='idle';});
    }
    return true;
  }
  function pick(x,y){
    if(anim)return null;
    viewRay(canvas,camera,ray,x,y);
    // Props are layered above the bezel; only tested in TV station by scene.
    const list=[face,flap]; if(tape.visible)list.push(grip);
    const hit=ray.intersectObjects(list,false)[0]?.object;
    return hit===grip?'tape-cassette':hit?'tape-deck':null;
  }
  function update(seconds,current){
    clock=seconds;
    if(anim){const {start,points,angles,duration,end}=anim,p=clamp((clock-start)/duration),u=p*2,j=Math.min(1,Math.floor(u)),k=smooth(u-j);
      tape.position.copy(points[j]).lerp(points[j+1],k);tape.rotation.y=T.MathUtils.lerp(angles[j],angles[j+1],k);
      if(p>=1){anim=null;end();changed();}
    }
    if(phase==='playing'&&current==='tv'){
      if(lastSeen!=='tv')timeOrigin=clock-index*3.4;
      index=Math.floor(Math.max(0,clock-timeOrigin)/3.4);
      if(index!==lastStep){lastStep=index;draw(index);}
    }
    lastSeen=current;
  }
  function panel(ui,p){
    if(!document.getElementById('vhs-panel-layout')){
      const style=document.createElement('style');style.id='vhs-panel-layout';
      style.textContent='@media(min-width:651px){#feature-panel:has([data-vhs-title]){width:clamp(156px,calc((100vw - 700px)/2),255px);padding:13px}#feature-panel:has([data-vhs-title]) h2{font-size:17px}#feature-panel:has([data-vhs-title]) button{font-size:13px;min-height:35px}}';
      document.head.append(style);
    }
    const h=document.createElement('h2');h.textContent='这一年的回忆';h.dataset.vhsTitle='';
    const d=document.createElement('p');d.setAttribute('role','status');
    const act=document.createElement('button');act.type='button';
    const b=document.createElement('button');b.type='button';b.textContent='选择本机照片';
    const file=document.createElement('input');file.type='file';file.accept='image/*';file.multiple=true;file.hidden=true;
    file.setAttribute('aria-label','选择本机照片');
    const status=()=>{act.disabled=!!anim;act.textContent=phase==='held'?'放入录像带':phase==='playing'?'退出录像带':'拿起录像带';d.textContent=phase==='idle'?'拿起电视上方的录像带，再把它放进播放器。':phase==='held'?'点播放器的带仓，放入录像带。':phase==='playing'?'照片正在电视屏幕里播放。点带仓可退出。':'正在移动录像带…';};
    const observer=new MutationObserver(()=>{if(!p.contains(d)){canvas.removeEventListener('tape-tv-change',status);observer.disconnect();}});
    status();canvas.addEventListener('tape-tv-change',status);observer.observe(p,{childList:true});
    act.onclick=()=>activate(phase==='idle'?'tape-cassette':'tape-deck');
    b.onclick=()=>file.click();
    file.onchange=async()=>{
      if(pending)return;
      const chosen=Array.from(file.files??[]).slice(0,12).filter(x=>x.size<25*1024*1024&&x.type.startsWith('image/'));
      if(!chosen.length){ui.notice?.('没有可播放的照片。');return;}
      pending=true;const results=[];
      // Decode one at a time and keep only screen-sized images on memory-limited phones.
      for(const f of chosen){
        try{let bitmap=await createImageBitmap(f,{resizeWidth:768,resizeQuality:'high'});
          if(bitmap.height>768){const tall=bitmap;try{bitmap=await createImageBitmap(tall,{resizeHeight:768,resizeQuality:'high'});}finally{tall.close();}}
          results.push(bitmap);
        }catch{}
      }
      pending=false;
      if(!results.length){ui.notice?.('无法读取这组照片。');return;}
      for(const im of photos)im.close?.();photos=results;index=0;lastStep=0;timeOrigin=clock;if(phase==='playing')draw(0);
      ui.notice?.('已选 '+photos.length+' 张照片，仅在此浏览器播放，不上传。');changed();
    };
    p.append(h,d,act,b,file);
  }
  function targets(){
    const r=canvas.getBoundingClientRect();
    const project=(model,v)=>{
      const q=model.localToWorld(v).project(camera),x=r.left+(q.x+1)*.5*r.width,y=r.top+(1-q.y)*.5*r.height;
      return {pixel:[x,y],hit:pick(x,y)};
    };
    return {cassette:project(tape,vec(0,.009,.032)),deck:project(deck,vec(-.050,.011,.136)),screen:project(glassScreen,vec(0,0,.014))};
  }
  return {pick,activate,update,panel,targets,state:()=>({phase,slide:index,images:photos.length||3,screen:glassScreen.visible})};
}

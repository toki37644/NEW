import * as T from 'three';
import {el,button} from './api.js';

const tracks=[
  {title:'窗边微光',series:'01  ·  CHRISTMAS AT HOME',color:0xc4755d,bpm:76,notes:[64,67,69,67,64,62,60,0,60,64,67,72,71,67,64,0]},
  {title:'雪落屋檐',series:'02  ·  WINTER EVENING',color:0x6c9a87,bpm:92,notes:[72,71,67,64,67,69,67,0,62,64,67,69,72,69,64,0]},
];
function music(){
 let ctx,gain,timer,epoch=0,osc=new Set(),playing=-1;
 const stop=()=>{epoch++;clearTimeout(timer);for(const n of osc){try{n.stop();}catch{}}osc.clear();playing=-1;};
 function note(midi,start,hold,volume){
   if(!midi)return;
   const o=ctx.createOscillator(),env=ctx.createGain();o.type='sine';o.frequency.value=440*2**((midi-69)/12);
   env.gain.setValueAtTime(0,start);env.gain.linearRampToValueAtTime(volume,start+.025);env.gain.exponentialRampToValueAtTime(.001,start+hold);
   o.connect(env);env.connect(gain);osc.add(o);o.onended=()=>{osc.delete(o);o.disconnect();env.disconnect();};o.start(start);o.stop(start+hold+.012);
 }
 function unlock(){
   ctx??=new (window.AudioContext??window.webkitAudioContext)();
   if(!gain){gain=ctx.createGain();gain.gain.value=.38;gain.connect(ctx.destination);}
   return ctx.resume();
 }
 async function play(i){
   stop();const token=epoch;
   await unlock();if(token!==epoch)return false;
   let next=ctx.currentTime+.045,step=0;const {notes,bpm}=tracks[i],beat=60/bpm;playing=i;
   function tick(){if(token!==epoch)return;while(next<ctx.currentTime+.12){const n=notes[step++%notes.length];note(n,next,beat*.9,.29);if((step-1)%4===0)note(n?n-12:48,next,beat*1.8,.14);next+=beat;}timer=setTimeout(tick,45);}
   tick();return true;
 }
 return {stop,play,unlock,get playing(){return playing;}};
}
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const v=(x,y,z)=>new T.Vector3(x,y,z);
const smooth=t=>t*t*(3-2*t);
const matte=(color)=>new T.MeshStandardMaterial({color,roughness:.72});
function coverTexture(track){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const c=canvas.getContext('2d');
 c.fillStyle='#e3d3b5';c.fillRect(0,0,256,256);c.fillStyle=track===tracks[0]?'#8b4739':'#35554b';c.fillRect(9,9,238,238);
 c.strokeStyle='#e1c7a3';c.lineWidth=1.5;c.strokeRect(17,17,222,222);
 c.fillStyle='#e1c7a3';c.beginPath();c.arc(128,102,44,0,Math.PI*2);c.fill();
 c.fillStyle=track===tracks[0]?'#8b4739':'#35554b';c.beginPath();c.arc(128,102,35,0,Math.PI*2);c.fill();
 c.fillStyle='#eee2c6';c.font='700 27px serif';c.textAlign='center';c.fillText(track.title,128,183,213);
 c.font='10px Georgia';c.fillText(track.series,128,211,211);
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;return tex;
}
function heldMeshes(){
 const g=new T.Group(),sleeve=new T.Group(),disc=new T.Group();
 const shell=new T.Mesh(new T.BoxGeometry(.266,.266,.007),matte(0xc3ac87));sleeve.add(shell);
 const cover=new T.Mesh(new T.PlaneGeometry(.26,.26),new T.MeshBasicMaterial({side:T.DoubleSide}));cover.position.z=.004;sleeve.add(cover);
 const back=new T.Mesh(new T.PlaneGeometry(.26,.26),new T.MeshBasicMaterial({side:T.DoubleSide}));back.position.z=-.004;sleeve.add(back);
 const vinyl=new T.Mesh(new T.CylinderGeometry(.13,.13,.004,52),new T.MeshStandardMaterial({color:0x1b1816,roughness:.33,metalness:.18}));disc.add(vinyl);
 const label=new T.Mesh(new T.CircleGeometry(.037,24),matte(0xc4755d));label.rotateX(-Math.PI/2);label.position.y=.0023;disc.add(label);
 for(const r of [.052,.064,.075,.086,.099,.108,.117,.123]){
   const ring=new T.Mesh(new T.RingGeometry(r-.00045,r,44),matte(0x5e5349));ring.rotateX(-Math.PI/2);ring.position.y=.0021;disc.add(ring);
 }
 g.add(sleeve,disc);g.visible=false;return {g,sleeve,disc,cover,back,label};
}
export function createRecordInteraction(root,{scene,camera,canvas,current,render,reducedMotion=()=>false}){
 const sleeves=new Map(),deck=[],discParts=[],all=[],ray=new T.Raycaster(),uv=new T.Vector2(),m=heldMeshes(),songs=music();
 let phase='idle',held=null,selected=-1,press=null,draw=null,animToken=0,raf=0,lastSpin=0;
 root.updateMatrixWorld(true);
 root.traverse(o=>{
   if(!o.isMesh || !o.visible)return;
   const name=o.userData?.name || o.name;
   const lp=/^LP (?:Sleeve|spine print) (\d{2})(?:\.|$)/.exec(name);
   if(lp){
      const id=+lp[1];if(!sleeves.has(id))sleeves.set(id,{parts:[],track:id>12?1:0,id});
      const entry=sleeves.get(id);entry.parts.push(o);if(name.startsWith('LP Sleeve'))entry.main=o;
      o.userData.recordSleeve=id;
   }
   if(/^Record\.(?:Player|Disc|Control|Tonearm)/.test(name))deck.push(o);
   if(/^Record\.Disc(?!\.Spindle)/.test(name))discParts.push(o);
   if(o.material&&!name.includes('Window.Frost'))all.push(o);
 });
 const map=tracks.map(coverTexture),nominal=deck.find(o=>(o.userData?.name||o.name)==='Record.Disc');
 const rim=deck.find(o=>(o.userData?.name||o.name)==='Record.Player');
 if(!nominal||!rim||sleeves.size===0)return null;
 const platter=new T.Box3().setFromObject(nominal).getCenter(v(0,0,0));
 platter.y=new T.Box3().setFromObject(nominal).max.y+.004;
 scene.add(m.g);
 for(const n of discParts)if((n.userData?.name||n.name)==='Record.Disc.CentreLabel'){
   n.material=n.material.clone();
 }
 const activeDisc=m.disc.clone(true);
 activeDisc.visible=false;activeDisc.position.copy(platter);scene.add(activeDisc);
 const activeFace=activeDisc.children[1];activeFace.material=activeFace.material.clone();
 const update=()=>{draw?.();render?.();};
 function state(){return {phase,held:held?.id??null,selected,playing:songs.playing};}
 function pulse(){
   if(raf||reducedMotion())return;
   lastSpin=performance.now();
   function spin(now){
      raf=0;if(songs.playing<0)return;
      activeDisc.rotation.y+=(now-lastSpin)*.00349;lastSpin=now;
      if(current()==='record')render?.();
      raf=requestAnimationFrame(spin);
   }raf=requestAnimationFrame(spin);
 }
 function tween(duration,paint){
   const token=++animToken;
   if(reducedMotion()){paint(1);render?.();return Promise.resolve(true);}
   return new Promise(done=>{
    const began=performance.now();
    function frame(now){if(token!==animToken){done(false);return;}
      const t=clamp((now-began)/duration,0,1);paint(smooth(t));render?.();
      if(t<1)requestAnimationFrame(frame);else done(true);
    }requestAnimationFrame(frame);
   });
 }
 const sPos=v(0,0,0),sQuat=new T.Quaternion(),yAxis=v(0,1,0),front=new T.Quaternion().setFromAxisAngle(yAxis,-Math.PI/2);
 const hand=v(platter.x-.18,platter.y+.10,platter.z-.12);
 let handScale=.7;
 function composeHand(){
   // Place the cover in the clear space left and below the platter as a
   // stable world-space pose chosen once, rather than attach it to the screen.
   const rect=canvas.getBoundingClientRect(),portrait=rect.width<rect.height;
   const from=camera.position;
   const aim=v(portrait?-.48:-.34,portrait?.025:-.08,.2).unproject(camera).sub(from);
   const x=clamp(from.x+(platter.x-from.x)*.47,from.x+.12,platter.x-.10);
   if(Math.abs(aim.x)>.02)hand.copy(from).addScaledVector(aim,(x-from.x)/aim.x);
   const local=hand.clone().applyMatrix4(camera.matrixWorldInverse);
   const px=portrait?.36:.19;
   handScale=clamp((2*-local.z*Math.tan(T.MathUtils.degToRad(camera.fov*.5))*rect.width/rect.height*px)/.266,.42,.9);
 }
 async function pull(rec){
   if(phase!=='idle'||!rec?.main)return;
   held=rec;phase='pulling';composeHand();
   rec.main.getWorldPosition(sPos);rec.main.getWorldQuaternion(sQuat);
   for(const o of rec.parts)o.visible=false;
   m.g.visible=true;m.sleeve.visible=true;m.disc.visible=false;
   m.cover.material.map=map[rec.track];m.back.material.map=map[rec.track];m.cover.material.needsUpdate=m.back.material.needsUpdate=true;
   m.sleeve.position.set(0,0,0);m.sleeve.rotation.set(0,0,0);m.sleeve.scale.setScalar(1);m.g.position.copy(sPos);m.g.quaternion.copy(sQuat);update();
   const reached=await tween(650,t=>{
      const slide=clamp(t*2,0,1),lift=clamp(t*2-1,0,1);
      m.g.position.copy(sPos);m.g.position.x-=.235*smooth(slide);
      m.g.position.lerp(hand,smooth(lift));m.g.quaternion.copy(sQuat).slerp(front,smooth(lift));m.sleeve.scale.setScalar(1+(handScale-1)*smooth(lift));
   });
   if(reached){phase='held';update();}
 }
 function restore(){
   animToken++;
   if(held)for(const o of held.parts)o.visible=true;
   held=null;m.g.visible=false;m.sleeve.visible=false;m.disc.visible=false;phase='idle';update();
 }
 async function playHeld(){
   if(phase!=='held'||!held)return;
   const rec=held;phase='placing';update();
   // Start/resume permission synchronously from the actual gesture, but don't
   // change the music until the vinyl visibly lands.
   const pressPlay=async()=>{const promise=songs.play(rec.track);await promise;};
   // reserveAudio is called here because this is still a pointer/key gesture.
   const reserve=audioGate().catch(()=>false);
   const discStart=v(hand.x-.005,hand.y+.05,hand.z+.03);
   const mid=v(platter.x-.025,platter.y+.15,platter.z+.015);
   m.g.quaternion.identity();m.g.position.copy(discStart);
   m.sleeve.position.set(0,-.027,-.030);m.sleeve.rotation.y=-Math.PI/2;
   m.disc.visible=true;m.disc.scale.setScalar(handScale);m.disc.rotation.set(0,0,Math.PI*.43);m.disc.position.set(0,0,0);m.label.material.color.setHex(tracks[rec.track].color);
   const ok=await tween(720,t=>{
     m.g.position.copy(t<.62?discStart.clone().lerp(mid,t/.62):mid.clone().lerp(platter,(t-.62)/.38));
     m.disc.rotation.z=(1-t)*Math.PI*.43;m.disc.scale.setScalar(handScale+(1-handScale)*t);
     m.sleeve.position.y=-.027+.1*t;m.sleeve.position.x=-.18*t;m.sleeve.position.z=-.03-.18*t;
     if(t>.45)m.sleeve.visible=false;
     if(t>.66){activeDisc.visible=false;for(const o of discParts)o.visible=false;}
   });
   if(!ok)return;
   for(const o of discParts)o.visible=false;
   activeDisc.visible=true;activeDisc.rotation.y=0;activeFace.material.color.setHex(tracks[rec.track].color);
   selected=rec.track;restore();
   try{await reserve;await pressPlay();pulse();}catch{window.v1UI?.notice('浏览器没有开启声音，请再点击唱盘。');}
   update();
 }
 // A tiny Web Audio gate is not a second context: preflight invokes the
 // playing state's shared context on user input without changing tracks.
 const audioGate=()=>songs.unlock();
 function stop(){songs.stop();if(raf){cancelAnimationFrame(raf);raf=0;}update();}
 function hit(x,y){
   const rect=canvas.getBoundingClientRect();uv.set((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2);
   ray.setFromCamera(uv,camera);
   const h=ray.intersectObjects(all.filter(o=>o.visible),false)[0]?.object;
   if(!h)return null;
   if(h.userData.recordSleeve)return sleeves.get(h.userData.recordSleeve);
   return deck.includes(h)?'deck':null;
 }
 function can(p){return (phase==='idle'&&p&&p!=='deck')||(phase==='held'&&p==='deck')||(phase==='idle'&&p==='deck'&&selected>=0&&songs.playing!==selected);}
 function action(p){
   if(phase==='held'&&p==='deck')return playHeld();
   if(phase==='idle'&&p&&p!=='deck')return pull(p);
   if(phase==='idle'&&p==='deck'&&selected>=0&&songs.playing!==selected)return songs.play(selected).then(()=>{pulse();update();}).catch(()=>window.v1UI?.notice('请再点一下唱盘以播放。'));
 }
 canvas.addEventListener('pointerdown',e=>{
   if(current()!=='record'||!e.isPrimary||e.button!==0)return;
   // Keep the scene orbit handler in charge of drags; actual prop actions
   // are consumed on pointerup only after the matching ray hit.
   const picked=hit(e.clientX,e.clientY);press=can(picked)?{id:e.pointerId,x:e.clientX,y:e.clientY,picked}:null;
 },true);
 canvas.addEventListener('pointerup',e=>{
   const p=press;press=null;
   if(current()!=='record'||!p||p.id!==e.pointerId||Math.hypot(e.clientX-p.x,e.clientY-p.y)>8||p.picked!==hit(e.clientX,e.clientY)||!can(p.picked))return;
   e.stopImmediatePropagation();
   // The scene also observes this gesture to support dragging. Release that
   // gesture through its existing cancel handler so the next tap is accepted.
   canvas.dispatchEvent(new PointerEvent('pointercancel',{pointerId:e.pointerId,bubbles:false}));
   void action(p.picked);
 },true);
 canvas.addEventListener('pointercancel',()=>{press=null;},true);
 addEventListener('roomview',e=>{
    if(e.detail!=='record'){
      draw=null;press=null;
      if(phase==='pulling'||phase==='held')restore();
      // A deliberate insert already in motion may finish; playback can
      // continue from anywhere in the room.
    }
 });
 function print(panel){
   const info=el('p',null,{className:'record-instruction'});info.setAttribute('role','status');panel.append(info);
   const actions=el('div',null,{className:'actions record-actions'});panel.append(actions);
   function redraw(){
      info.textContent=phase==='pulling'?'正在抽出唱片…':phase==='held'?'已抽出「'+tracks[held.track].title+'」。点唱盘放上去。':phase==='placing'?'换片中…':songs.playing>=0?'正在播放：'+tracks[songs.playing].title+'。点下层另一张唱片可以换歌。':'点唱片机下方的一张唱片抽出来。';
      actions.replaceChildren();
      if(phase==='held'){const put=button('放上唱盘',()=>playHeld()),back=button('放回去',()=>restore());actions.append(put,back);}
      if(phase==='idle'&&songs.playing>=0)actions.append(button('停下来',stop));
      if(phase==='idle'){
        const keys=el('details',null,{className:'record-alt-keys'});keys.append(el('summary','用按钮选唱片'));
        tracks.forEach((t,i)=>keys.append(button(t.title,()=>pull(sleeves.get(i?18:6)))));
        actions.append(keys);
      }
   }
   draw=redraw;redraw();
 }
 const controller={print,state,testTargets(){
   const rect=canvas.getBoundingClientRect();
   const proj=(point)=>{point.project(camera);return [rect.left+(point.x+1)*rect.width/2,rect.top+(1-point.y)*rect.height/2];};
   const records=[...sleeves.values()].map(rec=>{
     const b=new T.Box3().setFromObject(rec.main);const u=b.getCenter(v(0,0,0));u.x=b.min.x+.001;u.y=b.max.y-.033;
     const pixel=proj(u);return {id:rec.id,track:rec.track,pixel,hit:hit(...pixel)?.id??null};
   });
   const disk=proj(platter.clone());return {records,disk,discHit:hit(...disk)==='deck'};
 }};
 window.v32Record=controller;return controller;
}
export function record(ui,panel){
  const style=document.querySelector('link[data-physical-record]');
  if(!style){const css=el('link',null,{rel:'stylesheet',href:'./record-interaction.css'});css.dataset.physicalRecord='';document.head.append(css);}
  panel.classList.add('physical-record');
  panel.append(el('h2','挑张唱片'));
  window.v32Record?.print(panel);
  addEventListener('roomview',function clean(e){if(e.detail!=='record'){panel.classList.remove('physical-record');removeEventListener('roomview',clean);}});
}

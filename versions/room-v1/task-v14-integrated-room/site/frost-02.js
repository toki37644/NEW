(()=>{
 const glass=document.getElementById('glass'), shot=document.getElementById('windowShot');
 const room=document.getElementById('room');
 const ice=document.getElementById('ice'), ctx=ice.getContext('2d'), refract=glass.querySelector('.refract');
 const enterBtn=document.getElementById('enter'),again=document.getElementById('again');
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const W=360,H=540, MW=150,MH=225;
 const frostArt=document.createElement('canvas'), f=frostArt.getContext('2d');
 const soft=document.createElement('canvas'), blurred=soft.getContext('2d');
 // Test rendered pixels once, not just property presence (some engines expose partial support).
 const nativeBlur=(()=>{
   try {
     const canvas=document.createElement('canvas');canvas.width=canvas.height=9;
     const p=canvas.getContext('2d');
     if(!p || !('filter' in p))return false;
     p.filter='blur(1px)';p.fillStyle='#fff';p.fillRect(4,4,1,1);
     return p.getImageData(5,4,1,1).data[3]>0;
   } catch {return false;}
 })();
 // Three small separable box passes approximate the native Gaussian without revealing ornaments.
 const blurFallback=nativeBlur?null:(()=>{
   const c=document.createElement('canvas');c.width=90;c.height=135;
   const x=c.getContext('2d',{willReadFrequently:true});
   const scratch=new Uint8ClampedArray(c.width*c.height*4);
   const radii=[2,3,3];
   function pass(src,dst,r,horizontal){
     const span=horizontal?c.width:c.height, lines=horizontal?c.height:c.width;
     const step=horizontal?4:c.width*4, row=horizontal?c.width*4:4;
     const bound=i=>Math.max(0,Math.min(span-1,i));
     const count=2*r+1;
     for(let i=0;i<lines;i++){
       const start=i*row;
       for(let channel=0;channel<4;channel++){
         const index=start+channel;
         let sum=0;
         for(let j=-r;j<=r;j++)sum+=src[index+bound(j)*step];
         for(let n=0;n<span;n++){
           dst[index+n*step]=sum/count;
           sum+=src[index+bound(n+r+1)*step]-src[index+bound(n-r)*step];
         }
       }
     }
   }
   return (live,crop)=>{
     x.fillStyle='#343939';x.fillRect(0,0,c.width,c.height);
     x.drawImage(live,...crop,0,0,c.width,c.height);
     const pixels=x.getImageData(0,0,c.width,c.height);
     for(const r of radii){pass(pixels.data,scratch,r,true);pass(scratch,pixels.data,r,false);}
     x.putImageData(pixels,0,0);return c;
   };
 })();
 const mask=document.createElement('canvas'), m=mask.getContext('2d',{willReadFrequently:true});
 frostArt.width=ice.width=W;frostArt.height=ice.height=H;soft.width=W;soft.height=H;mask.width=MW;mask.height=MH;
 let hasSoft=false;
 let seed=91, down=null, prev=null, pending=0, inside=false, cancelEnter=0, runningTransition=false;
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 function noise(x,y){
  const val=(i,j)=>Math.abs(Math.sin(i*117.31+j*239.17+7.4)*13758.53)%1;
  const i=Math.floor(x),j=Math.floor(y), u=x-i,v=y-j,s=u*u*(3-2*u),t=v*v*(3-2*v);
  return (val(i,j)*(1-s)+val(i+1,j)*s)*(1-t)+(val(i,j+1)*(1-s)+val(i+1,j+1)*s)*t;
 }
 function art(){
  const img=f.createImageData(W,H), data=img.data;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const i=(y*W+x)*4,u=x/W,v=y/H,p=Math.min(u,1-u,v,1-v);
   const cloud=.53*noise(x/83,y/96)+.31*noise(x/17,y/23)+.16*noise(x/3,y/3);
   const edge=Math.exp(-p*12), tint=20*cloud;
   data[i]=180+tint;data[i+1]=199+tint;data[i+2]=218+tint;
   data[i+3]=Math.min(242,47+96*cloud+99*edge+rand()*23);
  }
  f.putImageData(img,0,0);
  function crystal(x,y,angle,l){
    const dx=Math.cos(angle),dy=Math.sin(angle);
    f.beginPath();f.moveTo(x,y);f.lineTo(x+dx*l,y+dy*l);
    for(let k=1;k<9;k++){
     const t=(k/10)*l, a=x+t*dx,b=y+t*dy,h=l*(.19-.012*k)*(.73+rand()*.62);
     for(const side of [-1,1]){
      const a2=angle+side*(.66+rand()*.22);const c=a+Math.cos(a2)*h,d=b+Math.sin(a2)*h;
      f.moveTo(a,b);f.lineTo(c,d);
      f.moveTo(a+(c-a)*.58,b+(d-b)*.58);f.lineTo(c+dx*h*.16,d+dy*h*.16);
     }
    }
    f.lineWidth=.42+rand()*.7; f.strokeStyle='rgba(228,242,253,'+(.06+rand()*.21)+')';f.stroke();
  }
  for(let n=0;n<104;n++){
   const k=n%4,x=k<2?(k===0?0:W)+(rand()-.5)*14:rand()*W,y=k<2?rand()*H:(k===2?0:H)+(rand()-.5)*18;
   const a=[0,Math.PI,Math.PI/2,-Math.PI/2][k]+(rand()-.5)*1.65;
   crystal(x,y,a,7+rand()*(k===3?59:43));
  }
  for(let n=0;n<3800;n++){const x=W*rand(),y=H*rand();f.fillStyle='rgba(237,246,255,'+(.04+rand()*.23)+')';f.fillRect(x,y,rand()*1.45+.2,rand()*1.2+.17);}
 }
 window.addEventListener('treeframe',()=>{
   if(!document.body.classList.contains('outside')||document.body.classList.contains('inside'))return;
   const live=document.getElementById('scene'), a=live.getBoundingClientRect(), g=glass.getBoundingClientRect();
   if(a.width<=0||g.width<=0)return;
   const sx=live.width/a.width,sy=live.height/a.height;
   blurred.fillStyle='#343939';blurred.fillRect(0,0,W,H);
    const crop=[(g.left-a.left)*sx,(g.top-a.top)*sy,g.width*sx,g.height*sy];
    blurred.save();
    if(nativeBlur){
     blurred.filter='blur(13px)';
     blurred.drawImage(live,...crop,-9,-9,W+18,H+18);
    }else{
     const filtered=blurFallback(live,crop);
     blurred.imageSmoothingEnabled=true;blurred.imageSmoothingQuality='high';
     blurred.drawImage(filtered,-9,-9,W+18,H+18);
    }
    blurred.restore();hasSoft=true;render();
    if(new URLSearchParams(location.search).get('qa')==='1')glass.dataset.preflightBlur=nativeBlur?'native':'fallback';
 });
 function render(){
  pending=0;
  ctx.clearRect(0,0,W,H);ctx.globalCompositeOperation='source-over';
  if(hasSoft){ctx.drawImage(soft,0,0);glass.classList.add('has-backdrop');}
  ctx.drawImage(frostArt,0,0);
  ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,0,0,W,H);ctx.globalCompositeOperation='source-over';
  if(!hasSoft) refract.style.setProperty('--frostMask','url("'+mask.toDataURL()+'")');
 }
 function brush(x,y,s){
  const rad=19+s*3,g=m.createRadialGradient(x,y,rad*.45,x,y,rad);
  g.addColorStop(0,'rgba(0,0,0,.98)');g.addColorStop(.72,'rgba(0,0,0,.65)');g.addColorStop(1,'rgba(0,0,0,0)');
  m.globalCompositeOperation='destination-out';m.fillStyle=g;
  m.fillRect(x-rad,y-rad,rad*2,rad*2);m.globalCompositeOperation='source-over';
 }
 function coord(e){let b=glass.getBoundingClientRect();return {x:(e.clientX-b.left)/b.width*MW,y:(e.clientY-b.top)/b.height*MH};}
 function cover(){
  const pix=m.getImageData(36,50,78,113).data;let count=0;
  for(let i=3;i<pix.length;i+=4){if(pix[i]<102)count++;}
  return count/(pix.length/4);
 }
 const STILL_MS=750;
 function clearEntryTimer(){
  if(cancelEnter){clearTimeout(cancelEnter);cancelEnter=0;}
 }
 function armAfterRelease(){
  clearEntryTimer();
  const released=performance.now();
  if(cover()<=.245)return;
  const alpha=m.getImageData(0,0,MW,MH).data;
  const cleared=(u,v)=>u>=0&&v>=0&&u<1&&v<1&&alpha[(Math.floor(v*MH)*MW+Math.floor(u*MW))*4+3]<102;
  if(!glass.dispatchEvent(new CustomEvent('frostready',{cancelable:true,detail:{cleared}})))return;
  cancelEnter=setTimeout(()=>{
   cancelEnter=0;
   if(down===null)enter();
  },Math.max(0,STILL_MS-(performance.now()-released)));
 }
 function enter(){
  if(inside||runningTransition)return;
  clearEntryTimer();runningTransition=true;down=null;prev=null;
  document.body.classList.add('inside');shot.classList.add('entering');
  enterBtn.disabled=true;
  const done=()=>{
   shot.hidden=true;room.inert=false;again.hidden=false;inside=true;runningTransition=false;
  };
  if(motion.matches)done(); else setTimeout(done,1370);
 }
 function reset(){
  clearEntryTimer();down=null;prev=null;shot.hidden=false;room.inert=true;again.hidden=true;inside=false;runningTransition=false;
  document.body.classList.remove('inside');shot.classList.remove('entering');enterBtn.disabled=false;
  hasSoft=false;glass.classList.remove('has-backdrop');
  m.clearRect(0,0,MW,MH);m.fillStyle='#fff';m.fillRect(0,0,MW,MH);render();window.dispatchEvent(new Event('frostreset'));enterBtn.focus({preventScroll:true});
 }
 function wipe(e){
  if(down!==e.pointerId||inside||runningTransition)return;
  const p=coord(e),u=prev||p,dist=Math.hypot(p.x-u.x,p.y-u.y),steps=Math.max(1,Math.ceil(dist/4));
  for(let k=1;k<=steps;k++){const v=k/steps;brush(u.x+(p.x-u.x)*v,u.y+(p.y-u.y)*v,Math.min(1,dist/27));}
  prev=p;if(!pending)pending=requestAnimationFrame(render);
 }
 glass.addEventListener('pointerdown',e=>{
  if(!hasSoft||!e.isPrimary||e.button!==0||inside||runningTransition||down!==null)return;
  clearEntryTimer();
  down=e.pointerId;prev=coord(e);glass.setPointerCapture(e.pointerId);wipe(e);
 });
 glass.addEventListener('pointermove',wipe);
 glass.addEventListener('pointerup',e=>{
  if(down!==e.pointerId)return;
  wipe(e);down=null;prev=null;armAfterRelease();
 });
 function cancelGesture(e){
  if(down!==e.pointerId)return;
  down=null;prev=null;clearEntryTimer();
 }
 glass.addEventListener('pointercancel',cancelGesture);
 glass.addEventListener('lostpointercapture',cancelGesture);
 function abandon(){down=null;prev=null;clearEntryTimer();}
 window.addEventListener('blur',abandon);window.addEventListener('pagehide',abandon);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)abandon();});
 enterBtn.addEventListener('click',enter);again.addEventListener('click',reset);
 art();m.fillStyle='#fff';m.fillRect(0,0,MW,MH);render();
})();

const {readFileSync}=require('node:fs'), assert=require('node:assert/strict'), vm=require('node:vm');
const root=__dirname+'/../dist/frost/frost.js';
const elm=()=>({events:{},flags:new Set(),get classList(){return {add:s=>this.flags.add(s),remove:s=>this.flags.delete(s),contains:s=>this.flags.has(s)}},addEventListener(k,f){this.events[k]=f},querySelector:()=>({style:{setProperty(){}}}),getBoundingClientRect:()=>({left:0,top:0,width:390,height:684}),setPointerCapture(){},focus(){}});
function harness(reduced=false){
 const glass=elm(), window=elm(), body=elm(), shot=elm(), room=elm(), again=elm(), enter=elm();
 let coverage=0,now=0,id=0;const tasks=new Map();
 const gradient=()=>({addColorStop(){}});const c=new Proxy({
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  getImageData:()=>({data:new Uint8ClampedArray(4*100).fill(255).map((v,i)=>i%4===3&&i/4<coverage*100?0:v)}),
  createRadialGradient:gradient
 },{get:(x,k)=>x[k]??(()=>{})});
 const canvas=()=>({getContext:()=>c,toDataURL:()=>'data:image/png;base64,'});
 const nodes={glass,windowShot:shot,room,again,enter,ice:canvas()};
 vm.runInNewContext(readFileSync(root,'utf8'),{
  document:{body,getElementById:k=>nodes[k],createElement:canvas},
  window,matchMedia:()=>({matches:reduced}),requestAnimationFrame:()=>1,
  setTimeout:(f,d)=>{tasks.set(++id,{f,t:now+d});return id},clearTimeout:i=>tasks.delete(i)
 });
 return {setCoverage:v=>coverage=v,entering:()=>body.flags.has('inside'),
  send:(s,x=200)=>glass.events[s]({pointerId:1,button:0,isPrimary:true,clientX:x,clientY:330}),
  skip:()=>enter.events.click(), reset:()=>again.events.click(), blur:()=>window.events.blur(),
  wait:ms=>{const end=now+ms;while(true){const task=[...tasks].filter(([,q])=>q.t<=end).sort((a,b)=>a[1].t-b[1].t)[0];if(!task)break;now=task[1].t;tasks.delete(task[0]);task[1].f()}now=end}
 };
}
let h=harness();
h.send('pointerdown',70);h.send('pointermove',330);h.setCoverage(.8);
h.wait(2300);assert.equal(h.entering(),false,'even a cleared pane cannot enter while the finger is down');
h.send('pointerup',330);h.wait(749);assert.equal(h.entering(),false,'stay on the reveal until the pause ends');
h.send('pointerdown',45);h.wait(1500);assert.equal(h.entering(),false,'re-touch cancels the old timer');
h.send('pointerup',70);h.send('lostpointercapture');h.wait(749);assert.equal(h.entering(),false);
h.wait(1);assert.equal(h.entering(),true);
h.wait(1400);h.reset();assert.equal(h.entering(),false);
h=harness();h.setCoverage(.12);h.send('pointerdown');h.send('pointerup');h.wait(3000);assert.equal(h.entering(),false);
h.setCoverage(.9);h.send('pointerdown');h.send('pointercancel');h.wait(3000);assert.equal(h.entering(),false);
h.send('pointerdown');h.send('pointerup');h.blur();h.wait(3000);assert.equal(h.entering(),false);
h=harness(true);h.skip();assert.equal(h.entering(),true);
console.log('PASS: hold, release pause, resume, insufficient clearing, cancel, blur, replay, and skip.');

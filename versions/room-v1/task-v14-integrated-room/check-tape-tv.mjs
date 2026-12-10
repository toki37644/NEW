import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile,mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
const origin=process.env.CHRISTMAS_PREVIEW_URL || 'http://127.0.0.1:8750';
async function until(fn,label,ms=85000){const end=Date.now()+ms;while(Date.now()<end){const r=await fn();if(r)return r;await delay(120);}throw Error(label);}
const profile=await mkdtemp(join(tmpdir(),'christmas-v12-smoke-'));
const chrome=spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--disable-extensions','--enable-webgl','--ignore-gpu-blocklist','--use-angle=d3d11','about:blank'],{windowsHide:true,stdio:'ignore'});
let ws;
try{
 const port=await until(async()=>{try{return (await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0];}catch{return null;}},'Chrome failed to start');
 const target=(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(t=>t.type==='page');
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise(resolve=>ws.addEventListener('open',resolve,{once:true}));
 let num=0;const pending=new Map(),errors=[];
 ws.addEventListener('message',({data})=>{const k=JSON.parse(data);if(k.id){const p=pending.get(k.id);pending.delete(k.id);k.error?p.reject(Error(k.error.message)):p.resolve(k.result);}else if(k.method==='Runtime.exceptionThrown')errors.push(k.params.exceptionDetails.exception?.description);});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++num;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const run=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description);return r.result.value;};
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 const width=Number(process.argv[2]||390),height=Number(process.argv[3]||844);
 const mobile=process.argv[4]!=='desktop', alt=process.argv.includes('altOverview'), overviewOnly=process.argv.includes('overviewOnly'),extra=alt?'&altOverview=1':'';
 await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile,screenOrientation:{type:mobile?'portraitPrimary':'landscapePrimary',angle:0}});
 await send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:5});
 const vp=async()=>run('({w:innerWidth,h:innerHeight})');
 const show=async id=>{try{await until(()=>run("previewQA.state().current==="+JSON.stringify(id)+"&&!previewQA.state().transition"),'camera '+id,11000);}catch(e){console.error(await run('JSON.stringify(previewQA.state())'));throw e;}};
 const gesture=async(points,held)=>{const dispatch=(type,point)=>send('Input.dispatchTouchEvent',{type,touchPoints:point?[{x:point[0],y:point[1],id:7,radiusX:4,radiusY:4,force:.8}]:[]});await dispatch('touchStart',points[0]);for(const point of points.slice(1))await dispatch('touchMove',point);if(held)await held();await dispatch('touchEnd');};
 const tap=async(x,y)=>mobile?gesture([[x,y]]):(await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1}),await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',buttons:0,clickCount:1}));
 const screen=async name=>{const {data}=await send('Page.captureScreenshot',{format:'png'});await writeFile((mobile?'mobile':'desktop-tight')+'-'+width+(alt?'-alt':'')+'-'+name+'.png',Buffer.from(data,'base64'));};
 const prop=async id=>{
   const targets=await run('previewQA.targets()'); const t=targets[id];
   assert(t.hit===id &&t.uv.every(v=>v>.01&&v<.99),JSON.stringify({id,t}));
   assert(await run("document.elementFromPoint("+t.pixel.join(',')+")?.tagName==='CANVAS'"),'visible '+id);
   await tap(...t.pixel);await show(id);
 };
 const press=async text=>{assert(await run("(()=>{const b=[...document.querySelectorAll('#feature-panel button')].find(e=>e.textContent==="+JSON.stringify(text)+");b?.click();return !!b})()"),text);};
 const back=async()=>{await run("document.querySelector('#overview').click()");await show('overview');};
 const ready=async(wipe=false)=>{
   await until(()=>run("!!window.v1UI?.data && !!window.previewQA && document.querySelector('#glass').classList.contains('has-backdrop')").catch(()=>false),'room ready');
   if(wipe&&mobile){
      const g=await run("(()=>{const b=document.querySelector('#glass').getBoundingClientRect();return [b.x,b.y,b.width,b.height]})()");
      const x=u=>Math.round(g[0]+g[2]*u), y=v=>Math.round(g[1]+g[3]*v), points=[];
      for(let i=0;i<11;i++){ const lr=[.16,.31,.48,.65,.81,.91];if(i%2)lr.reverse();for(const a of lr)points.push([x(a),y(.19+i*.056)]);}
      let heldAt;
      await gesture(points,async()=>{assert.equal(await run('previewQA.state().current'),'outside');assert.equal(await run('previewQA.state().transition'),null);heldAt=await run('performance.now()');});
      await show('overview'); const entry=await run('previewQA.state()');assert(entry.entryStartedAt-heldAt>=715,entry.entryStartedAt-heldAt);assert.equal(entry.entryPath.cleared,true);
   }else{await run("document.querySelector('#enter').click()");await show('overview');}
   await until(()=>run("document.querySelector('#windowShot').hidden"),'window overlay removed',10000);
 };
 await send('Page.navigate',{url:origin+'/?qa=1'});try{await ready(true);}catch(e){console.error(errors,await run('({error:window.previewError,main:[...document.scripts].map(x=>x.src),status:document.querySelector(\#status\)?.textContent,ready:!!window.previewQA})'));throw e;}
 await run("document.querySelector('#feature-notice').hidden=true");
 await prop('tv');
 await until(()=>run("previewQA.tapeTV?.state()?.phase==='idle'"),'tape state exposed');
 const tapeState=()=>run('previewQA.tapeTV.state()');
 const tapeTarget=async(key,id)=>{
    const t=(await run("previewQA.tapeTV.targets()"))[key];
    console.log(key, t);
    assert.equal(t.hit,id);
    assert(await run("document.elementFromPoint("+t.pixel.join(',')+")?.tagName==='CANVAS'"),'visible '+key);
    await tap(...t.pixel);
 };
 await screen('vhs-idle');await tapeTarget('cassette','tape-cassette');
 await until(async()=> (await tapeState()).phase==='held','cassette held');
 await screen('vhs-held');await tapeTarget('deck','tape-deck');
 await until(async()=> (await tapeState()).screen,'actual screen playing');
 await screen('vhs-play');await until(async()=> (await tapeState()).slide>0,'advance photo');
 await screen('vhs-next');
 await run("(async()=>{const c=document.createElement('canvas');c.width=32;c.height=24;const g=c.getContext('2d');g.fillStyle='#bd3744';g.fillRect(0,0,32,24);const blob=await new Promise(r=>c.toBlob(r));const dt=new DataTransfer();dt.items.add(new File([blob],'local-probe.png',{type:'image/png'}));const f=document.querySelector('#feature-panel input[type=file]');f.files=dt.files;f.dispatchEvent(new Event('change'));return true})()");
 await until(async()=>(await tapeState()).images===1,'local photo decoded',8000);
await tapeTarget('deck','tape-deck');
 await until(async()=> (await tapeState()).phase==='idle','cassette ejected');
 assert(!(await tapeState()).screen);
 assert.deepEqual(errors,[]);
 console.log('PASS',width,height,'cassette picked, inserted, CRT advanced photo, decoded local photo, ejected');
}finally{ws?.close();chrome.kill();}

import {el,button} from './api.js';
const tracks=[
  {title:'窗边微光',bpm:76,notes:[64,67,69,67,64,62,60,0,60,64,67,72,71,67,64,0]},
  {title:'雪落屋檐',bpm:92,notes:[72,71,67,64,67,69,67,0,62,64,67,69,72,69,64,0]},
];
let audio, gain, timer, next=0, step=0, selected=-1, source, playing=[];
function stop(){clearTimeout(timer);timer=null;source=0;for(const n of playing){try{n.stop();}catch{}}playing=[];}
function note(midi,start,hold,volume){
  if(!midi)return;const o=audio.createOscillator(),e=audio.createGain();o.type='sine';o.frequency.value=440*2**((midi-69)/12);e.gain.setValueAtTime(0,start);e.gain.linearRampToValueAtTime(volume,start+.025);e.gain.exponentialRampToValueAtTime(.001,start+hold);o.connect(e);e.connect(gain);playing.push(o);o.onended=()=>{playing=playing.filter(n=>n!==o);o.disconnect();e.disconnect();};o.start(start);o.stop(start+hold+.01);
}
async function start(i){
  stop();if(!audio){audio=new AudioContext();gain=audio.createGain();gain.gain.value=.38;gain.connect(audio.destination);}
  await audio.resume();selected=i;source=1;next=audio.currentTime+.045;step=0;
  const {notes,bpm}=tracks[i], beat=60/bpm;
  function tick(){if(!source)return;while(next<audio.currentTime+.12){const n=notes[step%notes.length];note(n,next,beat*.9,.29);if(step%4===0)note(n?n-12:48,next,beat*1.8,.14);next+=beat;step++;}timer=setTimeout(tick,45);}tick();
}
export function record(ui,panel){
  panel.append(el('h2','唱片机'),el('p',source?'正在播放：'+tracks[selected].title:'选择一张唱片。离开镜头后音乐会继续播放。'));
  tracks.forEach(({title},i)=>panel.append(button(title,async()=>{await start(i);ui.show('record');})));
  if(source)panel.append(button('停止播放',()=>{stop();ui.show('record');}));
}
let video, url;
export function tv(ui,panel){
  panel.append(el('h2','这一年的回忆'));
  const input=el('input',null,{type:'file',accept:'video/*'});input.setAttribute('aria-label','选择本机回忆视频');
  panel.append(el('p','还没有预置回忆片段。可以打开本机视频，仅此浏览器播放，不上传。'),input);
  if(!video){video=el('video',null,{controls:true,playsInline:true});video.addEventListener('error',()=>ui.notice('无法播放此视频，请换一个浏览器支持的视频文件。'));}
  if(url)panel.append(video);
  input.onchange=async()=>{const f=input.files?.[0];if(!f)return;if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(f);video.src=url;panel.append(video);try{await video.play();}catch{}};
}
export const pauseTV=()=>video?.pause();
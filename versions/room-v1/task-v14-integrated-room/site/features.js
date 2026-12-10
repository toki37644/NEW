import {record as physicalRecord} from './record-interaction.js';
import {api,el,button,imageURL} from './api.js';
import {tree} from './tree.js';
import {cards,hang} from './cards.js';
import {tv,record,pauseTV} from './media.js';
import {gifts,openGift} from './gifts.js';

export async function mount(scene){
  const style=el('link',null,{rel:'stylesheet',href:'./features.css'});document.head.append(style);
  const layer=el('div',null,{id:'tree-content'}),panel=el('section',null,{id:'feature-panel',hidden:true}),toast=el('p',null,{id:'feature-notice',hidden:true});
  toast.setAttribute('role','status');document.querySelector('#room').append(layer,panel);document.body.append(toast);
  let timer, nodes=[], active=null;
  const guide=el('span','',{className:'placement-preview',hidden:true});document.querySelector('#room').append(guide);
  const ui={room:null,data:null,invite:null,draft:null,spot:null,
    go(id){if(!scene.go(id)&&scene.current()!==id)ui.notice('这个镜头暂时无法进入，请先返回全景。');},
    placeDraft(x,y){if(!ui.draft)return;const next=scene.place(x,y);if(next){ui.spot=next;ui.show('hang');}else ui.notice('点在看得见的树枝上，再试一次。');},
    suggestSpot(){const next=scene.suggestSpot();if(next){ui.spot=next;ui.show('hang');}else ui.notice('没有找到合适的推荐点，请直接选一根树枝。');},
    notice(text){toast.textContent=text;toast.hidden=false;clearTimeout(timer);timer=setTimeout(()=>toast.hidden=true,6500);},
    async refresh(redraw=true){
      try{ui.data=await api('room.read',{room:ui.room});draw();if(redraw&&active)ui.show(active);}
      catch(e){panel.hidden=true;layer.replaceChildren();document.querySelector('#room').inert=true;ui.notice(e.message);throw e;}
    },
    show(id){
      if(active==='tv'&&id!=='tv')pauseTV(); active=['tree','desk','gifts','hang','tv','record'].includes(id)?id:null;panel.replaceChildren();
      panel.hidden=!active||!ui.data;
      paint();
      if(panel.hidden)return;
      panel.append(button('收起',()=>{panel.hidden=true;}));
      ({tree,desk:cards,gifts,hang,tv:scene.tapeTV?scene.tapeTV.panel:tv,record:window.v32Record?physicalRecord:record})[id](ui,panel);
    },
    dialog(title){
      document.querySelector('#content-dialog')?.remove();const d=el('dialog',null,{id:'content-dialog'});
      d.append(button('关闭',()=>{d.close();d.remove();}),el('h2',title));document.body.append(d);d.showModal();return d;
    },
    readCard(card){const d=ui.dialog(`${card.name} 的贺卡`);d.append(el('p',card.message));if(ui.data.role==='owner')d.append(button('移除这张卡',async()=>{await api('item.remove',{room:ui.room,id:card.id});d.close();d.remove();await ui.refresh();}));},
  };
  window.v1UI=ui;
  function draw(){
    layer.replaceChildren();nodes=[];const modelButtons=new Map();scene.syncCards?.(ui.data.items);
    for(const item of ui.data.items){
      if(item.kind==='card'){
        const b=button('✉',()=>ui.readCard(item));b.className='tree-item card'+(item.anchor?.startsWith('branch-v1-p32-')?' attached'+(scene.supports3DCards?' world-card':''):'');
        b.setAttribute('aria-label',`${item.name} 的贺卡`);layer.append(b);nodes.push({node:b,item});
      }else{
        const b=button(item.kind==='photo'?'查看照片':'查看挂饰',()=>{
          if(item.kind==='photo') ui.dialog('树上的照片').append(el('img',null,{src:imageURL(ui.room,item.image),alt:'树上的照片'}));
        });
        b.className='sr-only model-item';b.dataset.item=item.id;layer.append(b);modelButtons.set(item.id,b);
      }
    }
    scene.hanging.sync(ui.data.items.filter(i=>i.kind!=='card'),{
      room:ui.room,onSelect:id=>modelButtons.get(id)?.click(),canMove:()=>false,onMove:()=>{},onError:ui.notice,
    });
    ui.data.gifts.forEach((gift,i)=>{const b=button('🎁',()=>openGift(ui,gift));b.className=`gift-item ${gift.wrap}`;b.setAttribute('aria-label',`${gift.name} 的礼物`);layer.append(b);nodes.push({node:b,item:{x:(i%5)/5,y:Math.floor(i/5)*.3},gift:true});});
    paint();
  }
  function paint(){
    const current=scene.current();layer.hidden=current==='outside';guide.hidden=current!=='hang'||!ui.spot;if(!guide.hidden){const [x,y]=scene.project(ui.spot.x,ui.spot.y,false,ui.spot.anchor);guide.style.left=x*100+'%';guide.style.top=y*100+'%';}
    for(const {node,item,gift} of nodes){const [x,y]=scene.project(item.x,item.y,gift,item.anchor);node.hidden=gift?!['overview','gifts','tree'].includes(current):!['overview','tree'].includes(current);node.style.left=`${x*100}%`;node.style.top=`${y*100}%`;}
  }
  window.v1Scene={paint};
  addEventListener('roomview',e=>{paint();ui.show(e.detail);});
  await api('session');
  try{
    const token=new URLSearchParams(location.hash.slice(1)).get('invite');
    ui.room=(token?await api('invite.accept',{token}):await api('bootstrap')).room;
    await ui.refresh(false);ui.notice(token?'欢迎来做客。书桌上有信封，树下可以送礼物。':'这是你的圣诞小屋。');
  }catch(e){document.querySelector('#room').inert=true;document.querySelector('#windowShot').hidden=true;ui.notice(e.message);throw e;}
  setInterval(async()=>{if(document.hidden)return;try{await ui.refresh(false);}catch{}},12000);
  addEventListener('focus',()=>{ui.refresh(false).catch(()=>{});});
}

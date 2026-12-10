import {api,el,button,field,upload,imageURL} from './api.js';
export function gifts(ui,panel){
  const owner=ui.data.role==='owner';
  panel.append(el('h2',owner?'树下的礼物':'留下一份私密礼物'));
  if(!owner){
    panel.append(el('p','只有屋主拆开后才能看到内容。其他人只看见包装。'));
    const name=field(panel,'署名'), label=el('label','包装'),wrap=el('select');
    for(const [value,title] of [['red','红色丝带'],['gold','金色礼盒'],['snow','雪白包装']])wrap.append(el('option',title,{value}));
    label.append(wrap);panel.append(label);
    const typeLabel=el('label','礼物内容'),type=el('select');
    type.append(el('option','一段文字',{value:'text'}),el('option','一张图片',{value:'image'}));typeLabel.append(type);panel.append(typeLabel);
    const message=field(panel,'礼物文字','textarea'),file=field(panel,'礼物图片','file');file.accept='image/jpeg,image/png,image/webp';file.parentElement.hidden=true;
    type.onchange=()=>{message.parentElement.hidden=type.value!=='text';file.parentElement.hidden=type.value!=='image';};
    const key=crypto.randomUUID();let image=null;
    panel.append(button('包装好，送到树下',async()=>{if(type.value==='image'&&!image)image=await upload(file.files[0],'gift',ui.room);await api('gift.send',{room:ui.room,key,name:name.value,wrap:wrap.value,message:type.value==='text'?message.value:'',image:type.value==='image'?image:null});await ui.refresh(false);ui.notice('礼物已送达，内容仅屋主可读。');ui.show('gifts');}));
    file.onchange=()=>{image=null;};
  }
  if(!ui.data.gifts.length)panel.append(el('p','礼物会出现在这里。'));
  for(const gift of ui.data.gifts){
    const b=button(`${gift.name} · ${owner?(gift.opened?'再次查看':'拆开礼物'):'包装好的礼物'}`,()=>openGift(ui,gift));
    b.disabled=!owner;panel.append(b);
  }
}
export async function openGift(ui,gift){
  if(ui.data.role!=='owner'){ui.notice('这是给屋主的礼物，访客只能看到包装。');return;}
  const content=await api('gift.open',{room:ui.room,id:gift.id});
  const dialog=ui.dialog(`${content.name} 的礼物`);
  if(content.message)dialog.append(el('p',content.message));
  if(content.image)dialog.append(el('img',null,{src:imageURL(ui.room,content.image),alt:'私密礼物图片'}));
  await ui.refresh(false);
}

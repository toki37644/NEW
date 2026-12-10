import {api,el,button,field} from './api.js';
export function cards(ui,panel){
  panel.append(el('h2',ui.data.role==='owner'?'书桌上的信封':'写一张圣诞卡'));
  if(ui.data.role==='owner'){
    panel.append(el('p','这是朋友进屋后写贺卡的地方。你可以在树上查看挂好的祝福。'),button('去树边看祝福',()=>ui.go('tree')));return;
  }
  const name=field(panel,'署名','text',ui.draft?.name??''),message=field(panel,'祝福','textarea',ui.draft?.message??'');
  const save=()=>{ui.draft={name:name.value,message:message.value,key:ui.draft?.key??crypto.randomUUID()};};
  name.oninput=message.oninput=save;
  panel.append(button('写好了，去树边',()=>{save();if(!ui.draft.name.trim()||!ui.draft.message.trim())throw new Error('请先填写署名和祝福。');ui.go('hang');}));
}
export function hang(ui,panel){
  panel.append(el('h2','把祝福挂到树上'));
  if(!ui.draft){panel.append(button('回书桌写贺卡',()=>ui.go('desk')));return;}
  panel.append(el('p',ui.spot?'已预览挂卡位置，再点别处可换位置，确认后才挂上。':'点一根看得见的树枝，先预览位置。'));
  panel.append(button('试一个推荐位置',()=>ui.suggestSpot()));
  if(ui.spot)panel.append(button('确认挂上',async()=>{
    const d=ui.draft;
    await api('item.add',{room:ui.room,key:d.key,kind:'card',style:'card',name:d.name,message:d.message,...ui.spot});
    ui.draft=null;ui.spot=null;await ui.refresh(false);
    ui.notice('贺卡已挂上。');ui.go('tree');
  }));
  panel.append(button('返回修改',()=>ui.go('desk')));
}
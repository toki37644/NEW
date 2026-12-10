import {api,el,button,field} from './api.js';
export function tree(ui,panel) {
  panel.append(el('h2','树上的祝福'));
  const cards=ui.data.items.filter(x=>x.kind==='card');
  if(!cards.length)panel.append(el('p','还没有人挂上祝福。'));
  for(const card of cards)panel.append(button(card.name+' 的贺卡',()=>ui.readCard(card)));
  if(ui.data.role!=='owner')return;
  panel.append(el('h2','邀请朋友来小屋'));
  const share=el('div',null,{className:'sharing'});
  if(!ui.invite)share.append(button('生成邀请链接',async()=>{const inv=await api('invite.create',{room:ui.room});ui.invite=`${location.origin}/#invite=${inv.token}`;await ui.refresh(false);ui.show('tree');}));
  if(ui.invite){
    const link=field(share,'分享给朋友的链接','text',ui.invite);link.readOnly=true;
    share.append(button('复制邀请链接',async()=>{await navigator.clipboard.writeText(ui.invite);ui.notice('邀请已复制。');}));
  }
  if(ui.data.invites.length)share.append(button('撤销当前邀请',async()=>{await api('invite.revoke',{room:ui.room});ui.invite=null;await ui.refresh(false);ui.show('tree');ui.notice('旧邀请已撤销。');}));
  panel.append(share);
}

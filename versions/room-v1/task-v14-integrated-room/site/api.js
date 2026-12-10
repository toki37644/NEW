export async function api(op, args = {}) {
  const r = await fetch('/api', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({op,...args})});
  const data = await r.json();
  if (!r.ok) throw new Error(data.error === 'denied' ? '邀请已撤销或无权进入，请向屋主索取新邀请。' : data.error === 'forbidden' ? '只有屋主可以进行此操作。' : '没有保存成功，请检查内容后重试。');
  return data;
}
export function el(tag, text, attrs = {}) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  Object.assign(node, attrs);
  return node;
}
export function button(text, action) {
  const b = el('button', text, {type:'button'});
  b.onclick = async () => { b.disabled = true; try { await action(); } catch(e) { window.v1UI.notice(e.message); } finally { b.disabled = false; } };
  return b;
}
export function field(parent, label, type='text', value='') {
  const wrap=el('label', label), input=el(type==='textarea'?'textarea':'input', null, {value});
  if(type!=='textarea') input.type=type;
  input.maxLength=type==='textarea'?2000:60;
  wrap.append(input); parent.append(wrap); return input;
}
export async function upload(file, purpose, room) {
  if(!file || !['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>12*1024*1024) throw new Error('请选择 12 MB 内的 JPG、PNG 或 WebP 图片。');
  const bitmap = await createImageBitmap(file);
  const scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));
  const c=document.createElement('canvas'); c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale));
  c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close();
  return (await api('image.add',{room,purpose,content:c.toDataURL('image/png').split(',')[1]})).id;
}
export const imageURL=(room,id)=>`/image?room=${encodeURIComponent(room)}&id=${encodeURIComponent(id)}`;

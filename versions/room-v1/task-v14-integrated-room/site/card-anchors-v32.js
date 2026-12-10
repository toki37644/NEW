import * as T from 'three';
// Round to two millimetres, in model-space metres. The old normalised x/y
// remain for old preview data; only this version translates the 3D anchor.
const prefix='branch-v1-p32-', encode=n=>Math.round((n+8)*500).toString(36);
export const encodeTreePosition=p=>prefix+p.toArray().map(encode).join('.');
export function decodeTreePosition(anchor){
  if(typeof anchor!=='string'||!anchor.startsWith(prefix))return null;
  const s=anchor.slice(prefix.length).split('.');
  if(s.length!==3||s.some(v=>!/^[0-9a-z]{1,4}$/.test(v)))return null;
  const a=s.map(v=>parseInt(v,36)/500-8);
  if(a.some(v=>!Number.isFinite(v)||Math.abs(v)>8))return null;
  return new T.Vector3(...a);
}
const branchName=n=>/firneedle|bough|branch|twig|sprig|needle|trunk|spruce/i.test(n);
export function locateVisibleBranch({x,y,hitsAt,blocking,nameOf,roleOf,camera}){
  const samples=[[0,0],[-7,0],[7,0],[0,-7],[0,7],[-6,6],[6,6],[-6,-6],[6,-6]];
  let fallback=null;
  for(const [dx,dy] of samples){
    const hits=hitsAt(x+dx,y+dy).filter(h=>blocking(h.object));
    const visible=hits[0];
    if(!visible||roleOf(visible.object)!=='tree')continue;
    // Permit a visible bough just behind an ornament, not a bough through
    // the back of the tree or behind another piece of furniture.
    const branch=hits.find(h=>h.distance-visible.distance<.16&&roleOf(h.object)==='tree'&&branchName(nameOf(h.object)));
    const pull=p=>p.clone().lerp(camera.position,.014/Math.max(.014,p.distanceTo(camera.position)));
    fallback??=pull(visible.point);
    if(branch)return pull(branch.point);
  }
  return fallback;
}

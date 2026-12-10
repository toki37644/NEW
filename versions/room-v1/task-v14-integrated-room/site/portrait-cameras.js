import * as T from 'three';
import {framedShot,vector,corners} from './room-views.js';

// Aim/framing are station-specific. Furniture-wide boxes are deliberately
// not used for the writing, playback, or music close-ups.
const ROLE_KEYS={overview:'room',desk:'write',hang:'hang',tree:'share-read',record:'music',tv:'tv'};
const block=(center,t)=>[[-1,-1,-1],[-1,-1,1],[-1,1,-1],[-1,1,1],[1,-1,-1],[1,-1,1],[1,1,-1],[1,1,1]].map(k=>center.clone().add(new T.Vector3(...k.map((v,i)=>v*t[i]))));
const set=(pose,portrait,rise=0)=>{if(portrait)pose.rise+=rise;return pose;};
export function composeIntegratedView(id,c,aspect,boxes,treePoints){
  const p=aspect<.85;
  const s=c.stations.find(x=>x.id===ROLE_KEYS[id])?.threeYUpMeters;
  const center=(id)=>vector(c.anchorsAndCameras['Anchor.'+id].threeXYZ_m);
  let aim,eye,points,margin,rise=0;
  if(id==='overview'){
    if(!p)return null;
    eye=vector([-1.36,1.29,1.41]);aim=vector([.20,1.30,-1.14]);
    // Full tree, the gift pile and navigation props rather than cabinet and sofa edges.
    points=[...treePoints,...corners(boxes.gifts),center('Desk'),center('CRT'),center('Turntable')];
    margin=[.90,.90];rise=.080;
  }else if(id==='desk'){
    aim=center('Desk').add(new T.Vector3(.045,.012,-.045));eye=vector(p?[.485,1.10,-1.41]:[.478,1.10,-1.36]);
    points=block(aim,p?[.245,.016,.165]:[.32,.025,.16]);margin=p?[.82,.73]:[.88,.79];rise=.165;
  }else if(id==='hang'){
    aim=vector([c.treeCenterThree[0]+.10,1.41,-.72]);eye=vector(p?[-.96,1.43,.27]:[-.97,1.43,.36]);
    points=block(aim,p?[.34,.42,.055]:[.50,.43,.055]);margin=[.91,.81];rise=.13;
  }else if(id==='tree'){
    aim=vector(s.lookAtUnitDistance);
    eye=vector(p?[-1.15,1.50,1.43]:[-1.20,1.51,1.35]);
    points=treePoints; margin=p?[.91,.70]:[.94,.91];rise=.13;
  }else if(id==='record'){
    aim=center('Turntable');eye=vector(p?[.86,.90,-1.485]:[.78,.81,-1.475]);
    if(p){
      points=block(aim,[.155,.045,.195]);margin=[.90,.74];rise=.16;
    }else{
      // Two work surfaces must be visible in the same shot: top platter
      // and the real records directly below, without widening to the TV.
      const top=aim.clone(),rack=top.clone().set(1.20,.253,-1.455);
      aim=top.clone().lerp(rack,.43);
      points=[...block(top,[.13,.045,.195]),...block(rack,[.018,.083,.194])];
      margin=[.89,.84];
    }
  }else if(id==='tv'){
    aim=center('CRT').add(new T.Vector3(0,p?0:.075,.064));eye=aim.clone().add(new T.Vector3(p?-.70:-.76,.015,0));
    points=block(aim,p?[.022,.207,.304]:[.030,.281,.36]);margin=[.91,.82];rise=.14;
  }else if(id==='gifts'){
    aim=boxes.gifts.getCenter(new T.Vector3());eye=aim.clone().add(new T.Vector3(.10,.26,p?.8:.68));
    points=corners(boxes.gifts);margin=p?[.87,.69]:[.88,.85];rise=.155;
  }else return null;
  return set(framedShot(eye,aim,aspect,points,margin),p,rise);
}
import * as T from 'three';
import {decodeTreePosition} from './card-anchors-v32.js';

export function createSavedCardMeshes(scene){
  const root=new T.Group();root.name='User greeting cards | read-only models';scene.add(root);
  const meshes=new Map();
  const cardGeo=new T.BoxGeometry(.092,.112,.0025);
  const linerGeo=new T.PlaneGeometry(.070,.084);
  const inkGeo=new T.PlaneGeometry(.049,.0028);
  const pinGeo=new T.SphereGeometry(.008,10,8);
  const ribbonGeo=new T.PlaneGeometry(.006,.019);
  const cream=new T.MeshStandardMaterial({color:0xe9c998,roughness:.91});
  const inner=new T.MeshStandardMaterial({color:0xf2debc,roughness:.9,side:T.DoubleSide});
  const ink=new T.MeshStandardMaterial({color:0x8e493a,roughness:.95,side:T.DoubleSide});
  const gold=new T.MeshStandardMaterial({color:0xe8aa55,roughness:.27,metalness:.46});
  const make=(p,id)=>{
    const g=new T.Group();g.position.copy(p);g.rotation.set(.07,0,-.105);g.name='Saved greeting card';
    const face=new T.Mesh(cardGeo,cream);face.position.y=-.074;g.add(face);
    const liner=new T.Mesh(linerGeo,inner);liner.position.set(0,-.074,.0018);g.add(liner);
    for(let i=0;i<3;i++){
      const line=new T.Mesh(inkGeo,ink);line.position.set(0,-.061-i*.014,.0021);line.scale.x=i===2?.65:1;g.add(line);
    }
    const ribbon=new T.Mesh(ribbonGeo,ink);ribbon.position.set(0,-.011,.003);g.add(ribbon);
    const pin=new T.Mesh(pinGeo,gold);g.add(pin);
    g.userData.cardId=id;root.add(g);return g;
  };
  return {
    sync(items){
      const keys=new Set();
      for(const item of items){
        if(item.kind!=='card')continue;
        const p=decodeTreePosition(item.anchor);if(!p)continue;
        keys.add(item.id);if(!meshes.has(item.id))meshes.set(item.id,make(p,item.id));
      }
      for(const [key,o] of meshes)if(!keys.has(key)){o.removeFromParent();meshes.delete(key);}
      return meshes.size;
    },
    count:()=>meshes.size,
  };
}
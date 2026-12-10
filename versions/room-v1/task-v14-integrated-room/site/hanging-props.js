// img2threejs local functional-prop design: ../props/design-contract.json.
// Materials are shared directly from the approved tree. No room material edits.
import * as T from 'three';

function mesh(group,name,geometry,material,x=0,y=0,z=0){
  const m=new T.Mesh(geometry,material);m.name=name;m.position.set(x,y,z);group.add(m);return m;
}
function wire(group,name,points,radius,material){
  return mesh(group,name,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),32,radius,6,false),material);
}
export function createHangingProp(item,materials,texture){
  const root=new T.Group();root.name=`Hanging.${item.id}`;
  // Origin is the branch centerline. The wire loops across the upper half of the branch.
  wire(root,'Hook.saddle',[[-.011,-.016,0],[-.011,.005,0],[0,.011,0],[.011,.004,0],[.011,-.025,0],[.003,-.036,0],[-.004,-.032,0]],.0015,materials.gold);
  if(item.kind==='photo'){
    // Front faces local +Z. Separate jaws overlap the paper's top edge.
    const body=new T.Group();body.name='Polaroid';body.position.set(0,-.034,.005);root.add(body);
    mesh(body,'Paper.thickness',new T.BoxGeometry(.13,.158,.0015),materials.ivory,0,-.086,0);
    // Image area: 9 mm sides/top, 26 mm lower border; preserve sample aspect by crop.
    if(texture){
      const mat=new T.MeshBasicMaterial({map:texture,side:T.FrontSide});
      mat.userData.owned=true;
      mesh(body,'Photo.front',new T.PlaneGeometry(.112,.123),mat,0,-.0775,.00085);
    }
    const jaw=new T.Shape();
    jaw.moveTo(-.006,-.0175);jaw.lineTo(.006,-.0175);jaw.lineTo(.006,.012);jaw.lineTo(.0045,.0175);jaw.lineTo(-.0045,.0175);jaw.lineTo(-.006,.012);jaw.closePath();
    for(const side of [-1,1]){
      const geo=new T.ExtrudeGeometry(jaw,{depth:.003,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.0007,bevelThickness:.0005});
      const m=mesh(body,`Clip.jaw.${side}`,geo,materials.ivory,0,0,side>0?.0012:-.0042);m.rotation.x=side*.045;
    }
    const spring=mesh(body,'Clip.spring',new T.TorusGeometry(.0035,.0008,5,12),materials.iron,0,.002,.005);
    spring.rotation.y=Math.PI/2;
    wire(body,'Clip.springLeg',[[-.006,-.004,.004],[0,-.005,.005],[.006,-.004,.004]],.0006,materials.iron);
  }else{
    mesh(root,'Bauble.cap',new T.CylinderGeometry(.009,.010,.010,12),materials.gold,0,-.038,0);
    if(item.style==='snow'){
      const body=new T.Group();body.position.y=-.089;root.add(body);
      for(let i=0;i<6;i++){
        const arm=new T.Group();arm.rotation.z=i*Math.PI/3;body.add(arm);
        mesh(arm,'Snow.arm',new T.BoxGeometry(.006,.052,.004),materials.ivory,0,.026,0);
        for(const side of [-1,1]){const fin=mesh(arm,'Snow.tip',new T.BoxGeometry(.004,.020,.004),materials.ivory,side*.007,.033,0);fin.rotation.z=-side*.65;}
      }
    }else mesh(root,'Bauble.shell',new T.SphereGeometry(.052,24,16),item.style==='gold'?materials.gold:materials.red,0,-.095,0);
  }
  root.traverse(o=>{if(o.isMesh){o.userData.itemId=item.id;o.frustumCulled=true;}});
  return root;
}

export function disposeProp(root){
  root.traverse(o=>{if(o.isMesh){o.geometry.dispose();if(o.material.userData.owned)o.material.dispose();}});
}

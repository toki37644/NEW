"""blender -b -P verify.py ; round-trip GLB geometry and inspect projected picks."""
import bpy,json,struct,math
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
from pathlib import Path
p=Path(__file__).resolve().parent
b=(p/'01-room.glb').read_bytes()
magic,version,total=struct.unpack_from('<4sII',b);assert magic==b'glTF' and version==2 and total==len(b)
j=json.loads(b[20:20+struct.unpack_from('<I',b,12)[0]])
assert sum(n['name']=='Window.OuterGlass' for n in j['nodes'])==1
a=json.loads((p/'anchors.json').read_text());nodes={n['name']:n for n in j['nodes']}
for name,data in a['anchorsAndCameras'].items():
 assert (Vector(nodes[name]['translation'])-Vector(data['threeXYZ_m'])).length<.0001,name
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(p/'01-room.glb'))
s=bpy.context.scene;report={}
for key in ['wide','phone']:
 name='Camera.interior-'+key;c=s.objects[name];s.camera=c
 s.render.resolution_x,s.render.resolution_y=(800,450) if key=='wide' else (450,800)
 # Use GLB perspective directly: Blender's importer sets its own sensor fit.
 g=next(x['perspective'] for x in j['cameras'] if x['name']=='interior-'+key)
 row={}
 for n in ['Tree','Gifts','Desk','CRT','Turntable']:
  pos=s.objects['Anchor.'+n].matrix_world.translation;v=c.matrix_world.inverted()@pos
  y=v.y/(-v.z*math.tan(g['yfov']/2));x=v.x/(-v.z*math.tan(g['yfov']/2)*g['aspectRatio'])
  uv=[round(.5*(1+x),4),round(.5*(1-y),4)]
  start=c.matrix_world.translation;ray=pos-start
  hit,_,_,_,ob,_=s.ray_cast(bpy.context.evaluated_depsgraph_get(),start,ray.normalized(),distance=ray.length+.16)
  assert hit and ob.name.startswith({'Tree':'Tree.','Gifts':'Gift.','Desk':'Letter.','Turntable':'Record.','CRT':'CRT.'}[n]),(n,ob)
  assert all(0<=z<=1 for z in uv),(key,n,uv)
  row[n]={'uv_from_top_left':uv,'first_hit':ob.name}
 report[key]=row
report['meshCount']=len(j['meshes']);report['cameraCount']=len(j['cameras']);report['glbBytes']=len(b)
report['punctualLights']=len(j['extensions']['KHR_lights_punctual']['lights'])
(p/'verified.json').write_text(json.dumps(report,indent=2))

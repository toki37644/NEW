"""Standalone 01 greybox. blender -b -P build.py"""
import bpy, math, json
from pathlib import Path
from mathutils import Vector
from math import sin,cos,pi
out=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
s=bpy.context.scene;s.unit_settings.system='METRIC'
mats={}
def material(rgb):
 if rgb in mats:return mats[rgb]
 m=bpy.data.materials.new(rgb);m.use_nodes=True
 col=tuple(((int(rgb[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))+(1,)
 m.diffuse_color=col;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=col
 if rgb=='d5b473':p.inputs['Emission Color'].default_value=col;p.inputs['Emission Strength'].default_value=.7
 mats[rgb]=m;return m
def shape(n,pos,size,c,kind='box',angle=0):
 if kind=='box':bpy.ops.mesh.primitive_cube_add(size=1,location=pos)
 elif kind=='ball':bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,radius=.5,location=pos)
 else:bpy.ops.mesh.primitive_cone_add(vertices=16,radius1=.5,radius2={'branch':.11,'shade':.3,'disc':.5}[kind],depth=1,location=pos)
 o=bpy.context.object;o.name=n;o.dimensions=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.rotation_euler.z=angle;o.data.materials.append(material(c))
 if kind=='box':
  mod=o.modifiers.new('Edge','BEVEL');mod.width=min(.018,min(size)*.18);mod.segments=2;o.modifiers.new('Normals','WEIGHTED_NORMAL')
 return o
plaster='c6c0ad';walnut='684f3c';oak='997855';dark='4b3e36';fir='4f6354';gold='d5b473'
# Back wall includes a passable side door at x=-2.66.
shape('Floor',(0,-.7,-.08),(6.52,6.3,.16),'917762')
for a,b in [(-3.26,-3.12),(-2.20,-2.13),(.27,3.26)]:shape('WindowWall.Pier',((a+b)/2,2.40,1.54),(b-a,.18,3.08),plaster)
shape('Door.Lintel',(-2.66,2.40,2.69),(.92,.18,.78),plaster)
for z,h in [(.38,.76),(2.865,.43)]:shape('WindowWall.Band',(-.93,2.40,z),(2.40,.18,h),plaster)
for x in [-3.24,3.24]:shape('SideWall',(x,-.7,1.54),(.12,6.32,3.08),plaster)
shape('OppositeWall.Solid',(0,-3.82,1.54),(6.52,.13,3.08),plaster)
shape('Ceiling',(0,-.7,3.12),(6.52,6.32,.08),plaster)
for x in [-2.13,.27]:shape('Window.Jamb',(x,2.40,1.705),(.055,.21,1.91),dark)
for z in [.735,2.67]:shape('Window.Sill' if z<1 else 'Window.Head',(-.93,2.39,z),(2.47,.28,.05),oak)
for i in range(1,6):shape('Window.Mullion',(-2.13+i*.4,2.36,1.705),(.018,.021,1.89),dark)
for i in range(1,4):shape('Window.Transom',(-.93,2.36,.76+1.89*i/4),(2.4,.022,.016),dark)
o=shape('Window.OuterGlass',(-.93,2.48,1.705),(2.40,.008,1.89),'c5d9e7');p=o.data.materials[0].node_tree.nodes.get('Principled BSDF');p.inputs['Alpha'].default_value=.014
shape('Snow.Sill',(-.93,2.54,.773),(2.42,.12,.032),'c9d4de')
shape('Desk.Top',(-.93,2.00,.735),(2.29,.51,.05),walnut)
for x in [-1.99,.13]:
 for y in [1.80,2.19]:shape('Desk.Leg',(x,y,.35),(.055,.055,.70),walnut)
for i in range(15):shape('Radiator.Fin',(-1.75+i*.115,2.21,.34),(.079,.13,.52),'b6a890')
shape('Letter.Placeholder',(-.83,1.90,.766),(.26,.17,.008),'d4c9a8',angle=.12)
shape('Stool.Seat',(-.97,1.53,.40),(.38,.35,.07),oak,'disc')
for dx,dy in [(-.12,-.10),(.12,-.10),(0,.13)]:shape('Stool.Leg',(-.97+dx,1.53+dy,.185),(.035,.035,.37),oak)
tx,ty=.59,1.12
shape('Tree.Trunk',(tx,ty,.21),(.12,.12,.42),walnut,'disc')
for i,(h,z,w) in enumerate([(.73,.64,1.13),(.72,.91,1.03),(.68,1.19,.84),(.62,1.46,.68),(.54,1.70,.49),(.46,1.93,.29)]):
 shape('Tree.Tier',(tx,ty,z),(w,w,h),['506150','536959','566e58'][i%3],'branch',angle=i*.31)
v=[(tx+( .17 if i%2==0 else .075)*sin(i*pi/5),ty,2.20+(.17 if i%2==0 else .075)*cos(i*pi/5)) for i in range(10)]+[(tx,ty-.055,2.20),(tx,ty+.055,2.20)]
me=bpy.data.meshes.new('Star');me.from_pydata(v,[],[(i,(i+1)%10,k) for i in range(10) for k in [10,11]]);o=bpy.data.objects.new('Tree.Star',me);s.collection.objects.link(o);me.materials.append(material(gold))
for i,(x,y,w,d,h,c) in enumerate([(.26,.70,.39,.29,.25,'ad7a53'),(.69,.60,.33,.24,.19,'a88e6b'),(.91,.81,.35,.31,.28,'9e5b49'),(.45,1.20,.30,.26,.27,'ab8767')]):
 shape('Gift.Box',(x,y,h/2),(w,d,h),c);shape('Gift.Band',(x,y,h/2),(.035,d+.005,h+.004),'c9b594')
shape('Rug',(0,-.06,.009),(3.19,1.20,.018),'9b7b66')
for x in [-2.58,-1.99]:shape('Fire.Surround',(x,1.04,.55),(.18,.46,1.10),'bcae97')
shape('Fire.DarkRecess',(-2.285,1.22,.44),(.46,.10,.87),'48413a')
shape('Fire.Mantel',(-2.285,1.03,1.12),(.93,.59,.12),'b8a891')
shape('Fire.Hearth',(-2.285,.99,.06),(.88,.58,.12),'91816e')
shape('Record.Table',(1.42,1.54,.49),(.52,.44,.06),oak)
for dx in [-.21,.21]:
 for dy in [-.16,.16]:shape('Record.Leg',(1.42+dx,1.54+dy,.23),(.036,.036,.46),walnut)
shape('Record.Player',(1.42,1.54,.56),(.46,.32,.07),dark);shape('Record.Disc',(1.39,1.54,.605),(.26,.26,.014),'474847','disc')
shape('CRT.Stand',(2.13,1.75,.32),(.79,.50,.64),walnut);shape('CRT.Case',(2.13,1.73,.93),(.72,.48,.58),'393a37')
shape('CRT.Screen',(2.09,1.477,.94),(.55,.044,.40),'576a71');shape('Lamp.Base',(2.16,1.73,1.30),(.15,.15,.18),oak,'ball');shape('Lamp.Shade',(2.16,1.73,1.48),(.30,.30,.21),gold,'shade')
def aim(o,a):o.rotation_euler=(Vector(a)-o.location).to_track_quat('-Z','Y').to_euler()
def light(n,l,a,c,p,size):
 d=bpy.data.lights.new(n,'AREA');d.energy=p;d.color=c;d.shape='DISK';d.size=size;o=bpy.data.objects.new(n,d);s.collection.objects.link(o);o.location=l;aim(o,a)
light('Study.Warm',(.6,-.6,2.87),(.7,1,.5),(1,.77,.55),210,2.5)
light('Study.Window',(-1,2.8,2.0),(.3,.6,1),(.59,.76,1),95,1.5)
light('Study.Fill',(-2,-1,2.5),(-1,1.5,.8),(1,.88,.71),95,2)
s.world=bpy.data.worlds.new('Blue winter ambient');s.world.use_nodes=True;s.world.node_tree.nodes['Background'].inputs[0].default_value=(.19,.32,.53,1)
def cv(v):return [round(v[0],5),round(v[2],5),round(-v[1],5)]
record={}
def empty(name,loc,look=None):
 o=bpy.data.objects.new(name,None);s.collection.objects.link(o);o.location=loc;o.empty_display_size=.1
 if look:aim(o,look)
 record[name]={'blenderXYZ_m':list(loc),'threeXYZ_m':cv(loc)}
 if look:record[name]['forwardThree']=cv((Vector(look)-o.location).normalized())
 return o
ex=(-1.98,3.94,1.61);it=(.05,-3.50,1.41);target=(.16,1.40,1.15)
for name,loc,look in [('ExteriorOpening',ex,(tx,ty,1.32)),('WindowPlane',(-.93,2.48,1.705),(-.93,1.48,1.705)),('InteriorWide',it,target),('Tree',(tx,ty,1.41),None),('Gifts',(.69,.474,.11),None),('Desk',(-.83,1.90,.772),None),('CRT',(2.09,1.452,.94),None),('Turntable',(1.39,1.54,.616),None)]:empty('Anchor.'+name,loc,look)
# A side door provides the continuous collision-free move around the closed glass.
path=[ex,(-2.64,3.11,1.62),(-2.68,2.40,1.62),(-2.79,1.68,1.62),(-2.85,.33,1.62),(-2.24,-.62,1.56),(-1.25,-2.18,1.49),it]
for i,p in enumerate(path):empty('Path.%02d'%i,p,(tx,ty,1.22))
shots={'exterior':(ex,(tx,ty,1.32),29,29),'interior':(it,target,31,28),'desk':((-.30,-.10,1.38),(-.95,1.97,.72),40,32),'gifts':((.16,-1.13,.65),(.56,.88,.26),40,31)}
cams={}
for name,(l,t,wide,tall) in shots.items():
 for aspect,lens in [('wide',wide),('phone',tall)]:
  if name=='interior' and aspect=='phone':t=(.57,1.20,1.15)
  key=name+'-'+aspect;d=bpy.data.cameras.new(key);o=bpy.data.objects.new('Camera.'+key,d);s.collection.objects.link(o);o.location=l;aim(o,t);d.lens=lens;d.clip_start=.035;cams[key]=o
  record[o.name]={'threeXYZ_m':cv(l),'forwardThree':cv((Vector(t)-o.location).normalized()),'lens_mm':lens,'aspect':aspect}
# Validate actual scene mesh rays, including clearance around the route.
bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
def hit(a,b):
 v=Vector(b)-Vector(a);ok,loc,_,_,obj,_=s.ray_cast(dg,Vector(a),v.normalized(),distance=v.length);return (obj.name if ok else None)
checks=0
for a,b in zip(path,path[1:]):
 for dx in [-.1,0,.1]:
  for dy in [-.1,0,.1]:
   for dz in [-.1,0,.1]:
    off=Vector((dx,dy,dz));name=hit(Vector(a)+off,Vector(b)+off);assert not name,(a,b,name);checks+=1
visibility={}
for n in ['Gifts','Desk','CRT','Turntable','Tree']:
 a=bpy.data.objects['Anchor.'+n].location
 visibility[n]=hit(it,a+(.15*(a-Vector(it)).normalized()))
# Front-to-back test: intersect layers on a deliberate mullion sightline.
def all_hits(start,d,length):
 a=Vector(start);v=Vector(d).normalized();end=a+v*length;names=[]
 for _ in range(60):
  ok,p,_,_,obj,_=s.ray_cast(dg,a,v,distance=(end-a).length)
  if not ok:break
  if not names or names[-1]!=obj.name:names.append(obj.name)
  a=p+v*.0001
 return names
layers=all_hits((-.93-.4,3,1.80),(0,-1,0),6)
assert layers[:2]==['Window.OuterGlass','Window.Mullion.001'],layers
jsonfile={'units':'metres','conversion':'(x,y,z) Blender -> (x,z,-y) Three','anchorsAndCameras':record,'routeThreePolyline':[cv(p) for p in path],'clearanceSamples':checks,'probeHalfWidth_m':.10,'layerRay':layers,'interiorFirstHits':visibility}
(out/'anchors.json').write_text(json.dumps(jsonfile,indent=2))
s.camera=cams['interior-wide'];s.render.engine='CYCLES';s.cycles.samples=12;s.cycles.use_denoising=False;s.render.resolution_x=800;s.render.resolution_y=450;s.render.resolution_percentage=100
bpy.ops.wm.save_as_mainfile(filepath=str(out/'01-room.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(out/'01-room.glb'),export_cameras=True,export_lights=True,export_yup=True,export_extras=True)
import sys
sys.path.insert(0,str(out))
from glb_cameras import apply
apply(out)
import os
for key,o in cams.items():
 if os.environ.get('ROOM01_SHOTS') and key not in os.environ['ROOM01_SHOTS'].split(','):continue
 s.camera=o;s.render.resolution_x,s.render.resolution_y=(800,450) if key.endswith('wide') else (450,800)
 s.render.filepath=str(out/(key+'.png'));bpy.ops.render.render(write_still=True)

"""Keep vertical camera framing identical to the Blender phone gate."""
import json, math, struct
from pathlib import Path
def apply(directory):
 path=directory/'01-room.glb'
 blob=path.read_bytes()
 length=struct.unpack_from('<I',blob,12)[0]
 model=json.loads(blob[20:20+length]); binary=blob[20+length:]
 anchors=json.loads((directory/'anchors.json').read_text())['anchorsAndCameras']
 for cam in model['cameras']:
  info=anchors['Camera.'+cam['name']]; portrait=info['aspect']=='phone'
  aspect=9/16 if portrait else 16/9
  cam['perspective'].update(aspectRatio=aspect,yfov=2*math.atan(36/(2*info['lens_mm']*(1 if portrait else aspect))))
 # glTF supports point, spot and directional lights. Preserve the study areas
 # in Blender and supply co-located point-light approximations for the test GLB.
 light_data=[('Study.Warm',[1,.77,.55],95),('Study.Window',[.59,.76,1],48),('Study.Fill',[1,.88,.71],46)]
 lights=[]
 for name,color,intensity in light_data:
  node=next(n for n in model['nodes'] if n['name']==name)
  node.setdefault('extensions',{})['KHR_lights_punctual']={'light':len(lights)}
  lights.append(dict(name=name,type='point',color=color,intensity=intensity,range=9.0))
 model.setdefault('extensions',{})['KHR_lights_punctual']={'lights':lights}
 ext=model.setdefault('extensionsUsed',[])
 if 'KHR_lights_punctual' not in ext:ext.append('KHR_lights_punctual')
 raw=json.dumps(model,separators=(',',':')).encode();raw+=b' '*(-len(raw)%4)
 path.write_bytes(struct.pack('<4sII',b'glTF',2,20+len(raw)+len(binary))+struct.pack('<I4s',len(raw),b'JSON')+raw+binary)
if __name__=='__main__':apply(Path(__file__).resolve().parent)

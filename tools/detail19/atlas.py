import bpy,os,glob,struct,json
from mathutils import Matrix
from pathlib import Path
for path in sorted(glob.glob('/tmp/azprep/*.glb')):
 stem=Path(path).stem
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=path,merge_vertices=False)
 meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
 bpy.ops.object.select_all(action='DESELECT')
 for obj in meshes:
  obj.select_set(True)
  bpy.context.view_layer.objects.active=obj
  uv=obj.data.uv_layers
  if not uv:raise ValueError('missing UV')
  uv.active.name='Skin'
  layer=uv.new(name='Art4K')
  uv.active=layer
  layer.active_render=True
 bpy.ops.object.mode_set(mode='EDIT')
 bpy.ops.mesh.select_all(action='SELECT')
 bpy.ops.uv.smart_project(angle_limit=1.12,island_margin=0.0007,correct_aspect=False,scale_to_bounds=True)
 bpy.ops.object.mode_set(mode='OBJECT')
 data={}
 for obj in meshes:
  mesh=obj.data
  data[obj.name]=[[round(float(u),7),round(1-float(v),7)] for u,v in (e.uv for e in mesh.uv_layers['Art4K'].data)]
  mesh.uv_layers.remove(mesh.uv_layers['Skin'])
 bpy.ops.export_scene.gltf(filepath='/tmp/azatlas/'+stem+'.glb',export_format='GLB',export_materials='NONE',export_texcoords=True,export_yup=True)
 Path('/tmp/azatlas/'+stem+'.json').write_text(json.dumps(data,separators=(',',':')))
 print('Done',stem,len(data))

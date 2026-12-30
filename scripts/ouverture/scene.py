import bpy,math,sys,os
from mathutils import Vector
# Photo « clair » (CC0, Didier Baertschiger), qui éclaire le verre.
ENV={'clair':os.path.join(os.path.dirname(os.path.abspath(__file__)),'clair.webp')}
def mat(name,f):
  m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree;n.nodes.clear();o=n.nodes.new('ShaderNodeOutputMaterial');s=f(n);n.links.new(s.outputs[0],o.inputs[0]);return m
def lathe(name,prof,m,seg=96,close=False):
  v=[];fa=[]
  for r,z in prof:
    for i in range(seg):
      a=2*math.pi*i/seg;v.append((r*math.cos(a),r*math.sin(a),z))
  k=len(prof)
  for j in range(k-1+(1 if close else 0)):
    j2=(j+1)%k
    for i in range(seg):fa.append((j*seg+i,j*seg+(i+1)%seg,j2*seg+(i+1)%seg,j2*seg+i))
  me=bpy.data.meshes.new(name);me.from_pydata(v,[],fa);me.validate();
  for p in me.polygons:p.use_smooth=True
  o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o);me.materials.append(m);
  import bmesh;b=bmesh.new();b.from_mesh(me);bmesh.ops.remove_doubles(b,verts=b.verts,dist=1e-5);bmesh.ops.recalc_face_normals(b,faces=b.faces);b.to_mesh(me);b.free()
  return o
def smooth(pts,n=8):
  out=[]
  for i in range(len(pts)-1):
    p0=pts[max(0,i-1)];p1=pts[i];p2=pts[i+1];p3=pts[min(len(pts)-1,i+2)]
    for k in range(n):
      t=k/n;out.append(tuple(.5*((2*p1[c])+(-p0[c]+p2[c])*t+(2*p0[c]-5*p1[c]+4*p2[c]-p3[c])*t*t+(-p0[c]+3*p1[c]-3*p2[c]+p3[c])*t**3) for c in (0,1)))
  out.append(pts[-1]);return out
def build(env,tint,strength=1.0,rot=0.0,cork=True,paper=True,rough=0,pcol=None,scol=(.42,.2,.06,1),shape='haute'):
  bpy.ops.wm.read_factory_settings(use_empty=True)
  s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.device='CPU'
  w=bpy.data.worlds.new('w');s.world=w;w.use_nodes=True;n=w.node_tree;bg=n.nodes['Background'];e=n.nodes.new('ShaderNodeTexEnvironment');e.image=bpy.data.images.load(ENV[env]);tc=n.nodes.new('ShaderNodeTexCoord');mp=n.nodes.new('ShaderNodeMapping');mp.inputs['Rotation'].default_value[2]=rot
  n.links.new(tc.outputs['Generated'],mp.inputs[0]);n.links.new(mp.outputs[0],e.inputs[0]);n.links.new(e.outputs[0],bg.inputs[0]);bg.inputs[1].default_value=strength
  def glass(t):
    g=t.nodes.new('ShaderNodeBsdfGlass');g.inputs['Color'].default_value=(*tint,1);g.inputs['Roughness'].default_value=rough;g.inputs['IOR'].default_value=1.47
    no=t.nodes.new('ShaderNodeTexNoise');no.inputs['Scale'].default_value=1.6;bu=t.nodes.new('ShaderNodeBump');bu.inputs['Strength'].default_value=.06;t.links.new(no.outputs[0],bu.inputs['Height']);t.links.new(bu.outputs[0],g.inputs['Normal'])
    lp=t.nodes.new('ShaderNodeLightPath');tr=t.nodes.new('ShaderNodeBsdfTransparent');tr.inputs[0].default_value=(*[c**.5 for c in tint],1);mx=t.nodes.new('ShaderNodeMixShader');t.links.new(lp.outputs['Is Shadow Ray'],mx.inputs[0]);t.links.new(g.outputs[0],mx.inputs[1]);t.links.new(tr.outputs[0],mx.inputs[2]);return mx
  G=mat('verre',glass)
  out=smooth([(.0,-1.62),(.35,-1.66),(.56,-1.68),(.66,-1.6),(.69,-1.4),(.69,-.6),(.69,.15),(.66,.42),(.52,.75),(.32,1.05),(.235,1.3),(.22,1.6),(.22,1.78)])+[(.285,1.79),(.3,1.84),(.3,1.95),(.28,2.0),(.235,2.01)]
  inn=[(.165,1.98),(.16,1.6),(.175,1.3),(.25,1.05),(.45,.75),(.585,.42),(.625,.15),(.625,-.6),(.625,-1.35),(.58,-1.48),(.4,-1.46),(.2,-1.38),(0,-1.34)]
  if shape=='ronde':
    out=smooth([(0,-1.38),(.5,-1.44),(.8,-1.36),(1.02,-1.0),(1.08,-.5),(1.0,.0),(.78,.42),(.45,.74),(.28,1.0),(.235,1.3),(.225,1.6),(.22,1.78)])+[(.285,1.79),(.3,1.84),(.3,1.95),(.28,2.0),(.235,2.01)]
    inn=[(.165,1.98),(.16,1.6),(.175,1.3),(.22,1.02),(.4,.72),(.72,.38),(.94,-.02),(1.02,-.5),(.96,-.97),(.76,-1.28),(.5,-1.34),(0,-1.28)]
  B=lathe('bouteille',out+smooth(inn),G)
  root=bpy.data.objects.new('racine',None);bpy.context.collection.objects.link(root);objs=[B]
  if cork:
    def co(t):
      p=t.nodes.new('ShaderNodeBsdfPrincipled');p.inputs['Roughness'].default_value=.85;v=t.nodes.new('ShaderNodeTexNoise');v.inputs['Scale'].default_value=14;v.inputs['Detail'].default_value=8;r=t.nodes.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.36;r.color_ramp.elements[0].color=(.19,.085,.03,1);r.color_ramp.elements[1].position=.56;r.color_ramp.elements[1].color=(.62,.37,.17,1);t.links.new(v.outputs[0],r.inputs[0]);t.links.new(r.outputs[0],p.inputs['Base Color']);b=t.nodes.new('ShaderNodeBump');b.inputs['Strength'].default_value=.5;t.links.new(v.outputs[0],b.inputs['Height']);t.links.new(b.outputs[0],p.inputs['Normal']);return p
    objs.append(lathe('liege',[(0,1.45),(.14,1.45),(.158,1.5),(.163,1.97),(.2,2.2),(.21,2.27),(.19,2.31),(0,2.32)],mat('liege',co)))
  if paper:
    def pa(t):
      p=t.nodes.new('ShaderNodeBsdfPrincipled');p.inputs['Roughness'].default_value=.9;v=t.nodes.new('ShaderNodeTexNoise');v.inputs['Scale'].default_value=3;v.inputs['Detail'].default_value=6;r=t.nodes.new('ShaderNodeValToRGB');r.color_ramp.elements[0].color=(.72,.6,.42,1);r.color_ramp.elements[1].color=(.93,.87,.75,1);t.links.new(v.outputs[0],r.inputs[0]);t.links.new(r.outputs[0],p.inputs['Base Color'])
      if pcol:
        r.color_ramp.elements[0].color=(*[c*.85 for c in pcol],1);r.color_ramp.elements[1].color=(*pcol,1)
      return p
    v=[];f=[];N=260;h=1.95
    for i in range(N+1):
      a=i/N*2*math.pi*3.6;r=.13+.135*i/N
      v+= [(r*math.cos(a),r*math.sin(a),-h/2),(r*math.cos(a),r*math.sin(a),h/2)]
    for i in range(N):f.append((2*i,2*i+2,2*i+3,2*i+1))
    me=bpy.data.meshes.new('papier');me.from_pydata(v,[],f);[setattr(p,'use_smooth',True) for p in me.polygons];me.materials.append(mat('papier',pa));o=bpy.data.objects.new('papier',me);bpy.context.collection.objects.link(o);o.modifiers.new('e','SOLIDIFY').thickness=.008
    o.location=(.16,.05,-.38);o.rotation_euler=(.03,.13,.6);objs.append(o)
    for dz in(-.025,.025):
      bpy.ops.mesh.primitive_torus_add(major_radius=.275,minor_radius=.017,major_segments=80);t=bpy.context.object;t.parent=o;t.location=(0,0,dz);t.rotation_euler=(.05*dz*20,0,0);t.data.materials.append(mat('ficelle',lambda t:(lambda p:(p.inputs['Base Color'].__setattr__('default_value',scol),p)[1])(t.nodes.new('ShaderNodeBsdfPrincipled'))))
  for o in objs:o.parent=root
  return s,root
def light(loc,size,power,color=(1,1,1),target=(0,0,0)):
  l=bpy.data.lights.new('l','AREA');l.size=size;l.energy=power;l.color=color;o=bpy.data.objects.new('l',l);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler();return o
def camera(loc,target=(0,0,.3),lens=85,ortho=None):
  c=bpy.data.cameras.new('c');c.lens=lens
  if ortho:c.type='ORTHO';c.ortho_scale=ortho
  o=bpy.data.objects.new('c',c);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler();bpy.context.scene.camera=o;return o
def render(path,w,h,samples=96,transparent=True):
  s=bpy.context.scene;s.render.resolution_x=w;s.render.resolution_y=h;s.cycles.samples=samples;s.cycles.use_denoising=True;s.cycles.max_bounces=16;s.cycles.transmission_bounces=14;s.cycles.transparent_max_bounces=16;s.render.film_transparent=transparent;s.cycles.film_transparent_glass=transparent;s.cycles.film_transparent_roughness=.1;s.cycles.caustics_refractive=False;s.cycles.caustics_reflective=False
  s.view_settings.view_transform='Standard';s.view_settings.look='None'
  s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGBA';s.render.filepath=path;bpy.ops.render.render(write_still=True)

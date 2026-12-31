import sys,os,math,random,time;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from scene import *
import bmesh,numpy as np
from scipy.spatial import Voronoi,Delaunay
from mathutils import Matrix,Euler,Quaternion
R=math.radians;FPS=30
clamp=lambda x:max(0,min(1,x));sm=lambda x:(lambda p:p*p*(3-2*p))(clamp(x));mix=lambda a,b,p:a+(b-a)*p
span=lambda f,a,b:clamp((f-a)/(b-a));ss=lambda f,a,b:sm(span(f,a,b));out3=lambda x:1-(1-clamp(x))**3;in2=lambda x:clamp(x)**2
rnd=random.Random(7);Tr=Matrix.Translation;Rot=lambda d,ax:Matrix.Rotation(R(d),4,ax);Sc=lambda k:Matrix.Scale(k,4)
T=(.91,.975,.93);PC=(.80,.62,.36);SC=(.30,.17,.07,1);ROT=1.2
s,root=build('soir',T,1.0,rot=ROT,pcol=PC,scol=SC);D=bpy.data.objects
whole=D['bouteille'];cork=D['liege'];oldpaper=D['papier'];strings=[o for o in D if o.name.startswith('Torus')]
G=whole.data.materials[0];PM=oldpaper.data.materials[0]
inb=oldpaper.matrix_local.copy();strloc=[Tr(t.location)@t.rotation_euler.to_matrix().to_4x4() for t in strings]
for o in(whole,cork,*strings):o.parent=None
bpy.data.objects.remove(oldpaper)
# --- morceaux de paroi
out=smooth([(.02,-1.62),(.35,-1.66),(.56,-1.68),(.66,-1.6),(.69,-1.4),(.69,-.6),(.69,.15),(.66,.42),(.52,.75),(.32,1.05),(.235,1.3),(.22,1.6),(.22,1.78)])+[(.285,1.79),(.3,1.84),(.3,1.95),(.28,2.0),(.235,2.01)]
inn=smooth([(.02,-1.34),(.2,-1.38),(.4,-1.46),(.58,-1.48),(.625,-1.35),(.625,-.6),(.625,.15),(.585,.42),(.45,.75),(.25,1.05),(.175,1.3),(.16,1.6),(.165,1.98)])
def arc(p):
  p=np.array(p);d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))];return p,d/d[-1],d[-1]
po,so,Lo=arc(out);pi_,si,Li=arc(inn);kz=[-1.6,-1.35,.15,.75,1.3,1.78]
def at_(p,s_,z):
  i=np.where((p[:-1,1]<=z)&(p[1:,1]>z)&(s_[1:]>.03))[0][-1];return s_[i]
ko=[0]+[at_(po,so,z) for z in kz[1:]]+[1];ki=[0]+[at_(pi_,si,z) for z in kz[1:]]+[1]
def surf(p,s_,k,q):
  u=q if k is None else np.interp(q,ko,ki);return np.interp(u,s_,p[:,0]),np.interp(u,s_,p[:,1])
W=2*math.pi*.6;TH=2*math.pi/W
def warp(a,q):return a+.05*np.sin(q*Lo*5+1)+.03*np.sin(q*Lo*13+a*2*TH),q+.006*np.sin(a*3*TH+2)*np.sin(q*math.pi)
def to3(A,q,extra=0):
  A,q=warp(A,np.clip(q,0,1));q=np.clip(q,0,1);th=A*TH;ro,zo=surf(po,so,None,q);ri,zi=surf(pi_,si,1,q);ro=ro+extra
  return np.c_[ro*np.cos(th),ro*np.sin(th),zo],np.c_[ri*np.cos(th),ri*np.sin(th),zi]
def chunks(need,classe,seed=7):
  """Découpe la paroi. need(a,b) : écart entre germes ; classe(i,a,q) : morceau d'un germe. Rend les objets et la ligne de coupe."""
  r=random.Random(seed);pts=[]
  for _ in range(20000):
    a,b=r.random()*W,r.random()*Lo;nd=need(a,b)
    if all(math.hypot(min(abs(a-x),W-abs(a-x)),b-y)>nd for x,y in pts):pts.append((a,b))
  pts=np.array(pts);n=len(pts);al=np.concatenate([pts+[dx,0] for dx in(0,-W,W)]);al=np.concatenate([al,al*[1,-1],[0,2*Lo]+al*[1,-1]]);V=Voronoi(al)
  ch=[classe(i,*pts[i]) for i in range(n)];nb={};groups={};seam=[]
  for (a,b),rv in zip(V.ridge_points,V.ridge_vertices):nb.setdefault(a,[]).append((b,rv));nb.setdefault(b,[]).append((a,rv))
  for i in range(n):groups.setdefault(ch[i],[]).append(i)
  res=[]
  for key_,cells in groups.items():
    vs=[];fs=[]
    def add(v):
      b=len(vs);vs.extend(map(tuple,v));return b
    for i in cells:
      P=[]
      for j,rr in nb[i]:
        a,b=V.vertices[rr[0]],V.vertices[rr[1]];a,b=(a,b) if tuple(a)<tuple(b) else (b,a);m=max(2,int(math.dist(a,b)/.045));seg=np.array([mix(a,b,k/m) for k in range(m+1)]);P.append(seg)
        if ch[j%n]!=key_ or not(-1e-6<al[j][1]<Lo+1e-6):
          o_,i_=to3(seg[:,0],seg[:,1]/Lo);bo=add(o_);bi=add(i_)
          for k in range(m):fs.append((bo+k,bo+k+1,bi+k+1,bi+k))
          if ch[j%n]!=key_:seam.append(to3(seg[:,0],seg[:,1]/Lo,.006)[0])
      P=np.concatenate(P);lo,hi=P.min(0),P.max(0);c=pts[i];g=np.array([(x,y) for x in np.arange(lo[0],hi[0],.06) for y in np.arange(lo[1],hi[1],.05)])
      if len(g):g=g[Delaunay(c+(P-c)*.9).find_simplex(g)>=0]
      Q=np.unique(np.concatenate([P,g.reshape(-1,2)]).round(7),axis=0);tri=Delaunay(Q);o_,i_=to3(Q[:,0],Q[:,1]/Lo);bo=add(o_);bi=add(i_)
      for t in tri.simplices:
        a,b,cc=Q[t]
        if abs((b-a)[0]*(cc-a)[1]-(b-a)[1]*(cc-a)[0])<1e-7:continue
        fs.append(tuple(int(bo+x) for x in t));fs.append(tuple(int(bi+x) for x in t[::-1]))
    me=bpy.data.meshes.new(str(key_));me.from_pydata([tuple(map(float,v)) for v in vs],[],fs);b=bmesh.new();b.from_mesh(me);bmesh.ops.remove_doubles(b,verts=b.verts,dist=2e-4);bmesh.ops.recalc_face_normals(b,faces=b.faces)
    for f in b.faces:f.smooth=True
    for e in b.edges:e.smooth=len(e.link_faces)==2 and e.calc_face_angle(0)<.6
    b.to_mesh(me);b.free();me.materials.append(G);o=bpy.data.objects.new(f'e{key_}',me);bpy.context.collection.objects.link(o);res.append((o,Vector(np.array(vs).mean(0)),key_))
  return res,seam
# --- feuille : axe du rouleau en z pour « rollpose », déroulée vers le bas
r0,pitch,LEN,WID=.13,.0375,4.47,1.95;M_=420
def sheetmesh(U,k=1):
  Rr=lambda d:math.sqrt(r0*r0+pitch*max(d,0)/math.pi);Ro=Rr(LEN-U);fo=2*math.pi*(Ro-r0)/pitch;v=[]
  for i in range(M_+1):
    u=LEN*i/M_
    if u<U:X,Y=.10*math.exp(-u*3)*(1 if U>.4 else U/.4)+.02*math.sin(u*2.2),-u
    else:
      r=Rr(LEN-u);a=math.pi+fo-2*math.pi*(r-r0)/pitch;X,Y=Ro+k*r*math.cos(a)+.02*math.sin(U*2.2)*(U>0),-U+k*r*math.sin(a)
    v+=[(-WID/2,-X,Y),(WID/2,-X,Y)]
  return v
rout=lambda U:math.sqrt(r0*r0+pitch*(LEN-U)/math.pi)
me=bpy.data.meshes.new('feuille');me.from_pydata(sheetmesh(0),[],[(2*i,2*i+1,2*i+3,2*i+2) for i in range(M_)]);me.materials.append(PM)
for p in me.polygons:p.use_smooth=True
sheet=bpy.data.objects.new('feuille',me);bpy.context.collection.objects.link(sheet);sheet.modifiers.new('e','SOLIDIFY').thickness=.008
def frompose(M,U=0):return M@Rot(90,'Y')@Tr((0,rout(U),U*.5))
def finale(M0,f,a,b,c):
  """Du rouleau posé en M0 à la feuille qui remplit l'écran : a départ, b début du déroulé, c écran couvert."""
  U=(LEN-.02)*ss(f,b,c-4)**1.15;p=ss(f,a,b+6);q=ss(f,b-4,c+2);m=M0@Rot(90,'Y');sc=m.to_scale().x
  loc=M0.to_translation().lerp(Vector((0,-.6,.35)),p).lerp(Vector((0,-8.4,.62)),q**1.25)
  e=Euler((R(4*(1-q)),0,R(-5*(1-q)))).to_quaternion();q0=m.to_quaternion()
  if q0.dot(e)<0:e=-e
  return U,Tr(loc)@q0.slerp(e,p).to_matrix().to_4x4()@Sc(mix(sc,1,p))@Tr((0,rout(U),U*.5))
# --- clés
last={}
def key(o,m,f):
  o.rotation_mode='QUATERNION';l,q,c=m.decompose()
  if o.name in last and q.dot(last[o.name])<0:q=-q
  last[o.name]=q.copy();o.location=l;o.rotation_quaternion=q;o.scale=c
  for k in('location','rotation_quaternion','scale'):o.keyframe_insert(k,frame=f)
def vis(o,a,b):
  for f,h in((-2,True),(a,False),(b,True)):o.hide_render=h;o.keyframe_insert('hide_render',frame=f)
def linear():
  for a in bpy.data.actions:
    for l in a.layers:
      for st in l.strips:
        for cb in st.channelbags:
          for fc in cb.fcurves:
            for k in fc.keyframe_points:k.interpolation='CONSTANT' if fc.data_path=='hide_render' else 'LINEAR'
# --- décor
k,z=6.4*math.cos(R(28)),6.4*math.sin(R(28))
LT=[light((-k,2,-z),9,800,(.72,1,.9)),light((k,2,z),9,800,(.72,1,.9)),light((-4,-5,5),1.6,380,(1,.97,.9)),light((4,-5,7),3,380,(1,.97,.9)),light((-1,-7,-3),2.5,160,(1,.95,.85))]
for l in LT:l.visible_camera=False
pl=bpy.data.lights.new('coeur','POINT');pl.color=(1,.72,.28);pl.shadow_soft_size=.25;coeur=bpy.data.objects.new('coeur',pl);bpy.context.collection.objects.link(coeur);coeur.visible_camera=False;coeur.visible_transmission=False;coeur.visible_glossy=False
w_=s.world.node_tree;L=w_.links;nd=w_.nodes
def N_(t,**k):
  n=nd.new(t)
  for a,b in k.items():setattr(n,a,b)
  return n
lin=lambda c:tuple(((v/255+.055)/1.055)**2.4 if v>10 else v/255/12.92 for v in c)
geo=N_('ShaderNodeNewGeometry');sep=N_('ShaderNodeSeparateXYZ');L.new(geo.outputs['Incoming'],sep.inputs[0])
ln=N_('ShaderNodeVectorMath',operation='LENGTH');cx=N_('ShaderNodeCombineXYZ');L.new(sep.outputs[0],cx.inputs[0]);L.new(sep.outputs[2],cx.inputs[2]);L.new(cx.outputs[0],ln.inputs[0])
g1=N_('ShaderNodeMapRange',interpolation_type='SMOOTHERSTEP');g1.inputs[1].default_value=0;g1.inputs[2].default_value=.135;g1.inputs[3].default_value=1;g1.inputs[4].default_value=0;L.new(ln.outputs['Value'],g1.inputs[0])
mc=N_('ShaderNodeMix',data_type='RGBA');mc.inputs[6].default_value=(*lin((6,58,79)),1);mc.inputs[7].default_value=(.012,.13,.19,1);L.new(g1.outputs[0],mc.inputs[0])
b2=N_('ShaderNodeBackground');L.new(mc.outputs[2],b2.inputs[0])
yy=N_('ShaderNodeMapRange',interpolation_type='SMOOTHSTEP')
for i,v in((1,-.86),(2,-.62),(3,1),(4,0)):yy.inputs[i].default_value=v
L.new(sep.outputs[1],yy.inputs[0]);ms=N_('ShaderNodeMixShader');L.new(yy.outputs[0],ms.inputs[0]);L.new(nd['Background'].outputs[0],ms.inputs[1]);L.new(b2.outputs[0],ms.inputs[2]);L.new(ms.outputs[0],[n for n in nd if n.type=='OUTPUT_WORLD'][0].inputs[0])
cam=camera((0,-13,.25),(0,0,.12),85);cam.data.dof.use_dof=True;cam.data.dof.aperture_fstop=.42;cam.data.clip_start=.01
def emission(name,col,power):
  m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree;n.nodes.clear();o=n.nodes.new('ShaderNodeOutputMaterial');e=n.nodes.new('ShaderNodeEmission');e.inputs[0].default_value=(*col,1);e.inputs[1].default_value=power;n.links.new(e.outputs[0],o.inputs[0]);return m
def rise(f,n=34,x0=.5,spin=-420,tilt0=62,tilt=-13,lean=-10,sc=.95):
  p=out3(f/n);return Tr((mix(x0,0,p),0,mix(-1.5,-.02,p)+.05*math.sin(f/9)*p))@Euler((R(lean*p),R(mix(tilt0,tilt,sm(f/n))+2*math.sin(f/8)*p),0)).to_matrix().to_4x4()@Rot(mix(spin,0,out3(f/(n+14))),'Z')@Sc(mix(.05,sc,p))@Tr((0,0,-.2))
def main(N,step):
  a=sys.argv;os.makedirs(a[1],exist_ok=True);w,h,sp=map(int,a[2:5]);linear();s.render.use_motion_blur=True;s.render.motion_blur_shutter=.45;s.render.use_persistent_data=False
  for f in([int(x) for x in a[5:]] or range(N)):
    p=f'{a[1]}/{f:04d}.png'
    if os.path.exists(p):continue
    t=time.time();s.frame_set(f);step(f);s.cycles.seed=f;render(p,w,h,sp,False);print('T',f,round(time.time()-t,1),flush=True)
def setsheet(U,k=1):
  sheet.data.vertices.foreach_set('co',np.array(sheetmesh(U,k),np.float32).ravel());sheet.data.update()
def heart(e,at):pl.energy=e;coeur.location=at
def look(loc,target=(0,0,.12),lens=85,focus=None):
  cam.location=loc;cam.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler();cam.data.lens=lens;cam.data.dof.focus_distance=focus or 13
def focusfin(f,b):return 13+min(0,sheet.matrix_world.translation.y) if f>b-6 else 13

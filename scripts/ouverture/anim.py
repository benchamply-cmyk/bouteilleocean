# Ouverture d'une bouteille : elle grandit, tourne, se fend, éclate, puis la feuille se déroule jusqu'à remplir l'écran.
# python anim.py <dossier> <largeur> <hauteur> <échantillons> [images...]
import sys,math,random,time;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from scene import *
import numpy as np
from scipy.spatial import Voronoi,Delaunay
from mathutils import Matrix,Euler
R=math.radians
FPS=30;N=112
RISE,CRACK,BURST,UNROLL,FULL=38,50,56,70,116
T=(.95,.995,.96);PC=(1,.6,.045);SC=(.004,.04,.075,1)
rnd=random.Random(7)
clamp=lambda x:max(0,min(1,x));sm=lambda x:(lambda p:p*p*(3-2*p))(clamp(x));mix=lambda a,b,p:a+(b-a)*p
out3=lambda x:1-(1-clamp(x))**3

s,root=build('clair',T,1.5,pcol=PC,scol=SC)
D=bpy.data.objects;whole=D['bouteille'];cork=D['liege'];oldpaper=D['papier'];strings=[o for o in D if o.name.startswith('Torus')]
G=whole.data.materials[0];PM=oldpaper.data.materials[0]
# --- éclats : Voronoï sur la paroi déroulée (angle, abscisse), épaissie ensuite
out=smooth([(.02,-1.62),(.35,-1.66),(.56,-1.68),(.66,-1.6),(.69,-1.4),(.69,-.6),(.69,.15),(.66,.42),(.52,.75),(.32,1.05),(.235,1.3),(.22,1.6),(.22,1.78)])+[(.285,1.79),(.3,1.84),(.3,1.95),(.28,2.0),(.235,2.01)]
inn=smooth([(.02,-1.34),(.2,-1.38),(.4,-1.46),(.58,-1.48),(.625,-1.35),(.625,-.6),(.625,.15),(.585,.42),(.45,.75),(.25,1.05),(.175,1.3),(.16,1.6),(.165,1.98)])
def arc(p):
  p=np.array(p);d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))];return p,d/d[-1],d[-1]
# correspondance par hauteur pour le corps : on repère chaque profil par des abscisses communes
po,so,Lo=arc(out);pi_,si,Li=arc(inn)
kz=[-1.6,-1.35,.15,.75,1.3,1.78]
def at(p,s,z):
  i=np.where((p[:-1,1]<=z)&(p[1:,1]>z)&(s[1:]>.03))[0][-1] if z>-1.6 else int(np.argmax(p[:,0]>.6));return s[i]
ko=[0]+[at(po,so,z) for z in kz[1:]]+[1];ki=[0]+[at(pi_,si,z) for z in kz[1:]]+[1]
def surf(p,s,k,q):  # q : abscisse normée de la paroi extérieure
  u=q if k is None else np.interp(q,ko,ki);return np.interp(u,s,p[:,0]),np.interp(u,s,p[:,1])
W=2*math.pi*.6 # largeur déroulée
def warp(a,q):
  return a+.05*np.sin(q*Lo*5+1)+.03*np.sin(q*Lo*13+a*2*math.pi/W*2),q*1+.006*np.sin(a*2*math.pi/W*3+2)*np.sin(q*math.pi)
pts=[]
hit=(W*.72,.44*Lo) # point d'impact, face à l'écran
for _ in range(20000):
  a,b=rnd.random()*W,rnd.random()*Lo;d=math.hypot(min(abs(a-hit[0]),W-abs(a-hit[0])),b-hit[1]);need=.085+.21*d
  if all(math.hypot(min(abs(a-x),W-abs(a-x)),b-y)>need for x,y in pts):pts.append((a,b))
pts=np.array(pts);n=len(pts)
al=np.concatenate([pts+[dx,0] for dx in(0,-W,W)]);al=np.concatenate([al,al*[1,-1],[0,2*Lo]+al*[1,-1]])
V=Voronoi(al);chunk=[]
for i in range(n):
  z=surf(po,so,None,pts[i][1]/Lo)[1];q=pts[i][1]/Lo
  chunk.append('fond' if q<ko[1]*1.02 else 'col' if q>ko[4]*1.0 else i)
nb={}
for (a,b),rv in zip(V.ridge_points,V.ridge_vertices):
  nb.setdefault(a,[]).append((b,rv));nb.setdefault(b,[]).append((a,rv))
groups={}
for i in range(n):groups.setdefault(chunk[i],[]).append(i)
def to3(A,q):
  A,q=warp(A,np.clip(q,0,1));q=np.clip(q,0,1);th=A*2*math.pi/W
  ro,zo=surf(po,so,None,q);ri,zi=surf(pi_,si,1,q)
  return np.c_[ro*np.cos(th),ro*np.sin(th),zo],np.c_[ri*np.cos(th),ri*np.sin(th),zi]
shards=[]
for key,cells in groups.items():
  vs=[];fs=[];smf=[]
  def add(v):
    b=len(vs);vs.extend(map(tuple,v));return b
  for i in cells:
    edges=[(V.vertices[r[0]],V.vertices[r[1]],j) for j,r in nb[i]]
    P=[]
    for a,b,j in edges:
      a,b=(a,b) if tuple(a)<tuple(b) else (b,a)
      m=max(2,int(math.dist(a,b)/.045));seg=np.array([mix(a,b,k/m) for k in range(m+1)]);P.append(seg)
      if chunk[j%n]!=key or not(-1e-6<al[j][1]<Lo+1e-6):
        o_,i_=to3(seg[:,0],seg[:,1]/Lo);bo=add(o_);bi=add(i_)
        for k in range(m):fs.append((bo+k,bo+k+1,bi+k+1,bi+k));smf.append(False)
    P=np.concatenate(P);lo,hi=P.min(0),P.max(0);c=pts[i]
    g=np.array([(x,y) for x in np.arange(lo[0],hi[0],.06) for y in np.arange(lo[1],hi[1],.05)]) if (hi-lo).min()>.06 else np.zeros((0,2))
    hull=Delaunay(np.unique(P.round(9),axis=0))
    if len(g):
      g=g[Delaunay(c+(P-c)*.9).find_simplex(g)>=0]
    Q=np.unique(np.concatenate([P,g]).round(7),axis=0);tri=Delaunay(Q);o_,i_=to3(Q[:,0],Q[:,1]/Lo);bo=add(o_);bi=add(i_)
    for t in tri.simplices:
      a,b,cc=Q[t]
      if abs(np.cross(np.r_[b-a,0],np.r_[cc-a,0])[2])<1e-7:continue
      fs.append(tuple(int(bo+x) for x in t));fs.append(tuple(int(bi+x) for x in t[::-1]));smf+=[True,True]
  v=np.array(vs);cen=v.mean(0)
  if key in('fond','col'):cen[:2]=0
  me=bpy.data.meshes.new(str(key));me.from_pydata((v-cen).tolist(),[],fs)
  import bmesh;b=bmesh.new();b.from_mesh(me);bmesh.ops.remove_doubles(b,verts=b.verts,dist=2e-4);bmesh.ops.recalc_face_normals(b,faces=b.faces)
  for f in b.faces:f.smooth=True
  for e in b.edges:e.smooth=len(e.link_faces)==2 and e.calc_face_angle(0)<.6
  b.to_mesh(me);b.free();me.materials.append(G)
  o=bpy.data.objects.new(f'e{key}',me);bpy.context.collection.objects.link(o);shards.append((o,Vector(cen),key))
print('éclats',len(shards),flush=True)
# --- poussière de verre
dust=[]
for k in range(260):
  z=rnd.uniform(-1.4,1.0);a=rnd.random()*2*math.pi;r=float(np.interp(z,po[20:,1],po[20:,0]));sz=.012+.05*rnd.random()**3
  v=[(sz*math.cos(t+rnd.random()),sz*math.sin(t+rnd.random())*rnd.uniform(.5,1.2),0) for t in(0,2.1,4.2)];th=.25*sz
  me=bpy.data.meshes.new('p');me.from_pydata([(*p[:2],h) for h in(-th,th) for p in v],[],[(2,1,0),(3,4,5),(0,1,4,3),(1,2,5,4),(2,0,3,5)]);me.materials.append(G)
  o=bpy.data.objects.new('p',me);bpy.context.collection.objects.link(o);dust.append((o,Vector((r*math.cos(a),r*math.sin(a),z)),'p'))
# --- mouvement de la bouteille
def base(f):
  p=out3(f/RISE);q=clamp((f-RISE)/(BURST-RISE))
  sc=mix(.05,.9,p)+.1*sm((f-20)/(BURST-20))
  shake=(q**2)*.022*(f<BURST) if f>RISE else 0
  x=shake*math.sin(f*2.9)+mix(.5,0,p);z=mix(-1.5,-.02,p)+.05*math.sin(f/9)+shake*math.cos(f*3.7)
  spin=mix(-420,0,out3(f/(BURST+4)));tilt=mix(62,-13,sm(f/RISE))+3*math.sin(f/8)*p
  return Matrix.Translation((x,0,z))@Euler((R(-10*p),R(tilt),0)).to_matrix().to_4x4()@Matrix.Rotation(R(spin),4,'Z')@Matrix.Scale(sc,4)@Matrix.Translation((0,0,-.2))
B0=base(BURST)
def slow(f): # temps physique : éclat vif, puis ralenti, puis reprise
  t=(f-BURST)/FPS;return .0 if t<=0 else .55*(1-math.exp(-t/.16))*.55+.22*t+.42*max(0,t-.75)**2
def shardpose(o,c,key,f):
  if f<CRACK:return None
  if f<BURST:
    g=.0012+.007*((f-CRACK)/(BURST-CRACK))**1.5
    d=Vector((c.x,c.y,c.z*.35));return base(f)@Matrix.Translation(c+d*g)@Matrix.Scale(.998,4)
  t=slow(f);w=B0@c;ctr=B0@Vector((0,0,-.1));u=o['u'];d=(w-ctr);d=d.normalized() if d.length>1e-3 else Vector((0,0,1))
  v=d*u[0]+Vector((u[1],u[2],u[3]));k=1.1
  p=w+v*((1-math.exp(-k*t))/k)+Vector((0,0,-3.2*t*t))
  return Matrix.Translation(p)@Matrix.Rotation(u[4]*t,4,Vector(u[5:8]))@(B0.to_3x3().to_4x4())@Matrix.Scale(.9965,4)
for o,c,key in shards+dust:
  big=key in('fond','col');sp=rnd.uniform(5,10)*(1.5 if key=='p' else 1)
  ax=Vector((rnd.gauss(0,1),rnd.gauss(0,1),rnd.gauss(0,1))).normalized()
  o['u']=[3.6 if big else sp,rnd.gauss(0,1.2)*(not big),rnd.gauss(-2.2,3)*(not big),rnd.uniform(0,2.4)+(3.5 if key=='col' else 0),rnd.uniform(1.5,3) if big else rnd.uniform(3,14),*ax]
# --- feuille : rouleau qui se déroule vers le bas
r0,pitch,LEN,WID=.13,.0375,4.47,1.95
def sheetmesh(U,me=None):
  M=420;x=[];d0=LEN-U;Rr=lambda d:math.sqrt(r0*r0+pitch*max(d,0)/math.pi);Ro=Rr(d0);fo=2*math.pi*(Ro-r0)/pitch
  v=[]
  for i in range(M+1):
    u=LEN*i/M
    if u<U:X,Y=.10*math.exp(-u*3)*(1 if U>.4 else U/.4)+.02*math.sin(u*2.2),-u   # légère vague
    else:
      r=Rr(LEN-u);a=math.pi+fo-2*math.pi*(r-r0)/pitch;X,Y=Ro+r*math.cos(a)+.02*math.sin(U*2.2)*(U>0),-U+r*math.sin(a)
    v+=[(-WID/2,-X,Y),(WID/2,-X,Y)]
  return v,Ro
v0,_=sheetmesh(0);me=bpy.data.meshes.new('feuille');me.from_pydata(v0,[],[(2*i,2*i+1,2*i+3,2*i+2) for i in range(420)]);me.materials.append(PM)
for p in me.polygons:p.use_smooth=True
sheet=bpy.data.objects.new('feuille',me);bpy.context.collection.objects.link(sheet);sheet.modifiers.new('e','SOLIDIFY').thickness=.008
# axe du rouleau : dans la bouteille il est vertical (z), la feuille l'a en x
inb=oldpaper.matrix_local.copy()
def sheetpose(f):
  U=(LEN-.02)*sm((f-UNROLL)/(FULL-UNROLL-4))**1.15;_,Ro=sheetmesh_R(U)
  M0=base(min(f,BURST))@inb;p=sm((f-BURST)/(UNROLL-BURST+6));q=sm((f-UNROLL+4)/(FULL-UNROLL+2))
  loc0=M0.to_translation();q0=(M0.to_3x3()@Matrix.Rotation(R(90),3,'Y')).to_quaternion() # x de la feuille -> axe
  sc=M0.to_scale().x
  loc=loc0.lerp(Vector((0,-.6,.35)),p);loc=loc.lerp(Vector((0,-8.4,.62)),q**1.25)
  rot=q0.slerp(Euler((R(4*(1-q)),0,R(-5*(1-q)))).to_quaternion(),p)
  off=Vector((0,Ro,0)).lerp(Vector((0,Ro,U*.5)),1)
  return U,Matrix.Translation(loc)@rot.to_matrix().to_4x4()@Matrix.Scale(sc,4)@Matrix.Translation(off)
def sheetmesh_R(U):return None,math.sqrt(r0*r0+pitch*(LEN-U)/math.pi)
def corkpose(f):
  if f<BURST:return base(f)
  t=slow(f);return Matrix.Translation(Vector((-.9*t,-1.2*t,5.2*t-3*t*t)))@B0@Matrix.Translation((0,0,1.9))@Matrix.Rotation(5*t,4,'X')@Matrix.Translation((0,0,-1.9))
for o in(whole,cork,oldpaper,*strings):o.parent=None
bpy.data.objects.remove(oldpaper)
strloc=[inb@Matrix.Translation(t.location)@t.rotation_euler.to_matrix().to_4x4() for t in strings]
def strpose(i,f):
  if f<BURST+3:return base(min(f,BURST))@strloc[i] if f<BURST else sheetpose(f)[1]@ (sheetpose(BURST)[1].inverted()@B0@strloc[i])
  t=(f-BURST-3)/FPS;m=strpose(i,BURST+2);return Matrix.Translation(((.8-i*1.8)*t,-2.5*t,.8*t-4*t*t))@m@Matrix.Rotation(3*t,4,'X')
# --- clés
def key(o,m,f):
  o.matrix_world=m
  if m is None:return
  o.rotation_mode='QUATERNION';l,q,sc=m.decompose()
  if 'q' in o:
    pq=Vector(o['q']);q=q if q.dot(__import__('mathutils').Quaternion(pq))>=0 else -q
  o['q']=list(q);o.location=l;o.rotation_quaternion=q;o.scale=sc
  for k in('location','rotation_quaternion','scale'):o.keyframe_insert(k,frame=f)
def vis(o,a,b): # visible de a à b exclu
  for f,h in((-1,True),(a,False),(b,True)):o.hide_render=h;o.keyframe_insert('hide_render',frame=f)
def linear(o):
  a=o.animation_data.action
  for l in a.layers:
    for st in l.strips:
      for cb in st.channelbags:
        for fc in cb.fcurves:
          for k in fc.keyframe_points:k.interpolation='CONSTANT' if fc.data_path=='hide_render' else 'LINEAR'
for f in range(-1,N+1):
  if f<=CRACK:key(whole,base(f),f)
  key(cork,corkpose(f),f);key(sheet,sheetpose(f)[1],f)
  for i,t in enumerate(strings):key(t,strpose(i,f),f)
  if f>=CRACK-1:
    for o,c,k in shards:
      key(o,shardpose(o,c,k,max(f,CRACK)),f)
  if f>=BURST-1:
    for o,c,k in dust:key(o,shardpose(o,c,k,max(f,BURST)),f)
vis(whole,0,CRACK);[vis(o,CRACK,N+9) for o,_,_ in shards];[vis(o,BURST,N+9) for o,_,_ in dust]
for o in[whole,cork,sheet,*strings,*[x[0] for x in shards+dust]]:linear(o)
# --- lumières
k,z=6.4*math.cos(R(28)),6.4*math.sin(R(28))
light((-k,2,-z),9,800,(.72,1,.9));light((k,2,z),9,800,(.72,1,.9));light((-4,-5,5),1.6,380,(1,.97,.9));light((4,-5,7),3,380,(1,.97,.9));light((-1,-7,-3),2.5,160,(1,.95,.85))
pl=bpy.data.lights.new('coeur','POINT');pl.color=(1,.72,.28);pl.shadow_soft_size=.25;po_=bpy.data.objects.new('coeur',pl);po_.visible_camera=False;po_.visible_transmission=False;po_.visible_glossy=False;bpy.context.collection.objects.link(po_)
def heart(f):
  a=sm((f-RISE+4)/(BURST-RISE))**2*90;a+=700*math.exp(-(f-BURST)/3.2) if f>=BURST else 0;return a*(1-sm((f-BURST-14)/16))
w_=s.world.node_tree;L=w_.links;nd=w_.nodes
def N_(t,**k):
  n=nd.new(t)
  for a,b in k.items():setattr(n,a,b)
  return n
NUIT=[((c/255+.055)/1.055)**2.4 if c>10 else c/255/12.92 for c in(6,58,79)]
geo=N_('ShaderNodeNewGeometry');sep=N_('ShaderNodeSeparateXYZ');L.new(geo.outputs['Incoming'],sep.inputs[0])
# l'arrière-plan (vers +y) est le bleu nuit de l'app, un peu plus clair au centre ; ailleurs, le ciel photo éclaire le verre
ln=N_('ShaderNodeVectorMath',operation='LENGTH');cx=N_('ShaderNodeCombineXYZ');L.new(sep.outputs[0],cx.inputs[0]);L.new(sep.outputs[2],cx.inputs[2]);L.new(cx.outputs[0],ln.inputs[0])
g1=N_('ShaderNodeMapRange',interpolation_type='SMOOTHERSTEP');g1.inputs[1].default_value=0;g1.inputs[2].default_value=.135;g1.inputs[3].default_value=1;g1.inputs[4].default_value=0;L.new(ln.outputs['Value'],g1.inputs[0])
mc=N_('ShaderNodeMix',data_type='RGBA');mc.inputs[6].default_value=(*NUIT,1);mc.inputs[7].default_value=(.012,.13,.19,1);L.new(g1.outputs[0],mc.inputs[0])
b2=N_('ShaderNodeBackground');L.new(mc.outputs[2],b2.inputs[0])
yy=N_('ShaderNodeMapRange',interpolation_type='SMOOTHSTEP');yy.inputs[1].default_value=-.86;yy.inputs[2].default_value=-.62;yy.inputs[3].default_value=1;yy.inputs[4].default_value=0;L.new(sep.outputs[1],yy.inputs[0])
ms=N_('ShaderNodeMixShader');L.new(yy.outputs[0],ms.inputs[0]);L.new(nd['Background'].outputs[0],ms.inputs[1]);L.new(b2.outputs[0],ms.inputs[2]);L.new(ms.outputs[0],[n for n in nd if n.type=='OUTPUT_WORLD'][0].inputs[0])
cam=camera((0,-13,.25),(0,0,.12),85)
cam.data.dof.use_dof=True;cam.data.dof.aperture_fstop=.42
def main(dst,w,h,sp,frames):
  s.render.use_motion_blur=True;s.render.motion_blur_shutter=.45
  import os
  for f in frames:
    p=f'{dst}/{f:04d}.png'
    if os.path.exists(p):continue
    t=time.time();s.frame_set(f)
    U,_=sheetpose(f);v,_=sheetmesh(U);sheet.data.vertices.foreach_set('co',np.array(v,np.float32).ravel());sheet.data.update()
    pl.energy=heart(f);po_.location=(B0 if f>BURST else base(f))@Vector((.1,-.35,-.3))
    j=.05*math.exp(-(f-BURST)/5) if f>=BURST else 0
    cam.location=(j*math.sin(f*2.3),-13,.25+j*math.cos(f*3.1))
    cam.data.dof.focus_distance=13+min(0,sheet.matrix_world.translation.y) if f>UNROLL-6 else 13
    s.render.use_persistent_data=False;s.cycles.seed=f
    render(p,w,h,sp,False);print('T',f,round(time.time()-t,1),flush=True)
if __name__=='__main__':
  a=sys.argv;os.makedirs(a[1],exist_ok=True);main(a[1],int(a[2]),int(a[3]),int(a[4]),[int(x) for x in a[5:]] or range(N))

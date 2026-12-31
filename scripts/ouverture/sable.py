# Le verre redevient sable, sur la plage : vraie photo en fond, bouteille plantée dans le sable, vent de gauche à droite.
from commun import *
import commun
N=178;S0,S1,UN,FULL=46,112,124,168
for l in LT:bpy.data.objects.remove(l)
# --- monde : la photo du soir éclaire la scène
L.new(nd['Background'].outputs[0],[n for n in nd if n.type=='OUTPUT_WORLD'][0].inputs[0]);nd['Background'].inputs[1].default_value=1.0
SOL=-1.60;LENS=50;SV=36/LENS;CZ=SOL+2.95;Y0,Y1=-14.6,-10.6
PD=60;HV=SV*(PD-Y0)*1.075;WV=HV*1900/1267;cxp=400/1900;hor=600/1267   # la photo couvre l'écran dès le recul maximal
im=bpy.data.images.load(ENV['soir'])
me=bpy.data.meshes.new('photo');x0=-cxp*WV;z1=CZ+hor*HV
me.from_pydata([(x0,PD,z1-HV),(x0+WV,PD,z1-HV),(x0+WV,PD,z1),(x0,PD,z1)],[],[(0,1,2,3)]);uv=me.uv_layers.new()
for i,c in enumerate(((0,0),(1,0),(1,1),(0,1))):uv.data[i].uv=c
MER=[]
def pm(t):
  # la photo, dont l'eau ondule un peu entre le sable et l'horizon
  n=t.nodes;l=t.links;e=n.new('ShaderNodeEmission');i=n.new('ShaderNodeTexImage');i.image=im;i.extension='EXTEND';uv=n.new('ShaderNodeTexCoord');sx=n.new('ShaderNodeSeparateXYZ');l.new(uv.outputs['UV'],sx.inputs[0])
  mp=n.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(16,46,1);l.new(uv.outputs['UV'],mp.inputs[0]);no=n.new('ShaderNodeTexNoise');no.noise_dimensions='4D';no.inputs['Detail'].default_value=2;no.inputs['Scale'].default_value=1;l.new(mp.outputs[0],no.inputs['Vector']);MER.append(no.inputs['W'])
  def rng_(x0,x1,y0,y1):
    m=n.new('ShaderNodeMapRange');m.interpolation_type='SMOOTHSTEP'
    for k,v in((1,x0),(2,x1),(3,y0),(4,y1)):m.inputs[k].default_value=v
    l.new(sx.outputs[1],m.inputs[0]);return m.outputs[0]
  mu=n.new('ShaderNodeMath');mu.operation='MULTIPLY';l.new(rng_(.20,.30,0,1),mu.inputs[0]);l.new(rng_(.46,.522,1,0),mu.inputs[1])
  sb=n.new('ShaderNodeVectorMath');sb.operation='SUBTRACT';sb.inputs[1].default_value=(.5,.5,.5);l.new(no.outputs['Color'],sb.inputs[0]);am=n.new('ShaderNodeVectorMath');am.operation='MULTIPLY';am.inputs[1].default_value=(.016,.011,0);l.new(sb.outputs[0],am.inputs[0])
  sc=n.new('ShaderNodeVectorMath');sc.operation='SCALE';l.new(am.outputs[0],sc.inputs[0]);l.new(mu.outputs[0],sc.inputs['Scale']);ad=n.new('ShaderNodeVectorMath');l.new(uv.outputs['UV'],ad.inputs[0]);l.new(sc.outputs[0],ad.inputs[1]);l.new(ad.outputs[0],i.inputs[0]);l.new(i.outputs[0],e.inputs[0]);return e
me.materials.append(mat('photo',pm));photo=bpy.data.objects.new('photo',me);bpy.context.collection.objects.link(photo);photo.visible_shadow=False;photo.visible_diffuse=False
# --- sol : sable humide modelé, fondu dans celui de la photo
def fbm(x,y):
  r=0
  for a,k,p in((.5,1.1,0),(.28,2.7,1.3),(.14,6.1,4),(.07,13.,2)):r=r+a*np.sin(k*x+p+1.7*np.sin(.7*k*y+p))*np.cos(.8*k*y-p+1.1*np.sin(.6*k*x))
  return r
nx,ny=420,420;gx=np.linspace(-6,6,nx);gy=np.linspace(-5,4,ny);GX,GY=np.meshgrid(gx,gy)
def relief(x,y):
  d=np.hypot(x,y*1.05);return .035*fbm(x,y)+.13*np.exp(-(np.maximum(d-.62,0)/.42)**2)*(1+.25*fbm(2*x+3,2*y))
GZ=SOL+relief(GX,GY)
gm_=bpy.data.meshes.new('sol');gm_.from_pydata(np.c_[GX.ravel(),GY.ravel(),GZ.ravel()].tolist(),[],[(j*nx+i,j*nx+i+1,(j+1)*nx+i+1,(j+1)*nx+i) for j in range(ny-1) for i in range(nx-1)])
for p in gm_.polygons:p.use_smooth=True
DRY=(.42,.30,.175,1);WET=(.095,.068,.052,1)
def nodes_sable(t,feather):
  n=t.nodes;l=t.links;p=n.new('ShaderNodeBsdfPrincipled');tc=n.new('ShaderNodeTexCoord')
  f=n.new('ShaderNodeTexNoise');f.inputs['Scale'].default_value=55;f.inputs['Detail'].default_value=3;l.new(tc.outputs['Object'],f.inputs[0])
  b=n.new('ShaderNodeBump');b.inputs['Strength'].default_value=.55;b.inputs['Distance'].default_value=.02;l.new(f.outputs[0],b.inputs['Height']);l.new(b.outputs[0],p.inputs['Normal'])
  r=n.new('ShaderNodeValToRGB');e=r.color_ramp.elements;e[0].position=.33;e[1].position=.68;l.new(f.outputs[0],r.inputs[0])
  if not feather:
    e[0].color=(.34,.21,.09,1);e[1].color=(.86,.66,.38,1);l.new(r.outputs[0],p.inputs['Base Color']);p.inputs['Roughness'].default_value=.8;return p
  e[0].color=(.6,.6,.6,1);e[1].color=(1.35,1.35,1.35,1)
  ln=n.new('ShaderNodeVectorMath');ln.operation='LENGTH';mp=n.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(1,1.35,0);l.new(tc.outputs['Object'],mp.inputs[0]);l.new(mp.outputs[0],ln.inputs[0])
  big=n.new('ShaderNodeTexNoise');big.inputs['Scale'].default_value=1.3;big.inputs['Detail'].default_value=4;l.new(tc.outputs['Object'],big.inputs[0])
  ad=n.new('ShaderNodeMath');ad.operation='MULTIPLY_ADD';ad.inputs[1].default_value=1.1;l.new(big.outputs[0],ad.inputs[0]);l.new(ln.outputs['Value'],ad.inputs[2])
  d=n.new('ShaderNodeMapRange');d.interpolation_type='SMOOTHSTEP'
  for i,v in((1,1.2),(2,2.5),(3,0),(4,1)):d.inputs[i].default_value=v
  l.new(ad.outputs[0],d.inputs[0]);m=n.new('ShaderNodeMix');m.data_type='RGBA';m.inputs[6].default_value=DRY;m.inputs[7].default_value=WET;l.new(d.outputs[0],m.inputs[0])
  mu=n.new('ShaderNodeMix');mu.data_type='RGBA';mu.blend_type='MULTIPLY';mu.inputs[0].default_value=1;l.new(m.outputs[2],mu.inputs[6]);l.new(r.outputs[0],mu.inputs[7]);l.new(mu.outputs[2],p.inputs['Base Color'])
  ro=n.new('ShaderNodeMapRange');ro.inputs[3].default_value=.9;ro.inputs[4].default_value=.42;l.new(d.outputs[0],ro.inputs[0]);l.new(ro.outputs[0],p.inputs['Roughness'])
  a=n.new('ShaderNodeMapRange');a.interpolation_type='SMOOTHERSTEP'
  for i,v in((1,1.9),(2,3.6),(3,1),(4,0)):a.inputs[i].default_value=v
  l.new(ad.outputs[0],a.inputs[0]);tr=n.new('ShaderNodeBsdfTransparent');mx=n.new('ShaderNodeMixShader');l.new(a.outputs[0],mx.inputs[0]);l.new(tr.outputs[0],mx.inputs[1]);l.new(p.outputs[0],mx.inputs[2]);return mx
gm_.materials.append(mat('sol',lambda t:nodes_sable(t,True)));sol=bpy.data.objects.new('sol',gm_);bpy.context.collection.objects.link(sol)
# petit tas qui reste à la place de la bouteille
nt=150;tx=np.linspace(-1.5,1.5,nt);TX,TY=np.meshgrid(tx,tx);td=np.hypot((TX-.12)/1.0,TY/.85)
TZ=.50*np.exp(-(td/.52)**1.7)*(1+.22*fbm(2.4*TX+1,2.4*TY))-.02+.012*fbm(9*TX,9*TY)-.5*np.clip((td-.75)/.5,0,1)**1.5
tm=bpy.data.meshes.new('tas');tm.from_pydata(np.c_[TX.ravel(),TY.ravel(),TZ.ravel()].tolist(),[],[(j*nt+i,j*nt+i+1,(j+1)*nt+i+1,(j+1)*nt+i) for j in range(nt-1) for i in range(nt-1)])
for p in tm.polygons:p.use_smooth=True
bm_=bmesh.new();bm_.from_mesh(tm);bmesh.ops.delete(bm_,geom=[v for v in bm_.verts if math.hypot(v.co.x-.12,v.co.y/.85)>.98],context='VERTS');bm_.to_mesh(tm);bm_.free()
tm.materials.append(mat('sec',lambda t:nodes_sable(t,False)));tas=bpy.data.objects.new('tas',tm);bpy.context.collection.objects.link(tas)
# --- lumières : soleil bas à gauche derrière, ciel doux, contre-jour froid
LT=[light((-9,7,2.2),2.2,2300,(1,.66,.34),(0,0,0)),light((-4,-9,7),6,420,(1,.86,.74),(0,0,0)),light((7,3,4),4,420,(.66,.78,1),(0,0,.3))]
for l in LT:l.visible_camera=False
PF=light((-1.2,-12.5,CZ+1.2),3,0,(1,.93,.78),(0,-8,CZ));PF.visible_camera=False;PF.visible_glossy=False
# --- pose : plantée dans le sable, un peu penchée
SCB=1.0
def base(f):return Tr((0,0,.02))@Euler((R(-5),R(-9),0)).to_matrix().to_4x4()@Rot(25,'Z')@Sc(SCB)
def cy(f):return mix(Y0,Y1,sm(clamp(f/50))**.9)-0 if f<50 else Y1+.35*0
# --- gouttes et grains collés au verre
rg=np.random.default_rng(3)
import mathutils
dv=[];df=[];ico=bmesh.new();bmesh.ops.create_icosphere(ico,subdivisions=2,radius=1);iv=np.array([v.co[:] for v in ico.verts]);if_=[[v.index for v in f.verts] for f in ico.faces]
nb=0
while nb<230:
  q_=rg.random();r1,z1_=surf(po,so,None,np.array([q_]));r2,z2_=surf(po,so,None,np.array([min(1,q_+.004)]))
  if z1_[0]<-1.3 or z1_[0]>1.75 or rg.random()>r1[0]/.7:continue
  a_=rg.random()*2*math.pi;tz=np.array([r2[0]-r1[0],z2_[0]-z1_[0]]);tz/=np.linalg.norm(tz)+1e-9;nr,nz=tz[1],-tz[0]
  c=np.array([math.cos(a_),math.sin(a_)]);p=np.array([*(r1[0]*c),z1_[0]]);nn_=np.array([*(nr*c),nz]);t1=np.array([-c[1],c[0],0]);t2=np.cross(nn_,t1)
  k_=.010+.034*rg.random()**3;o=len(dv);dv+=(p+np.outer(iv[:,0]*k_*rg.uniform(.85,1.1),t1)+np.outer(iv[:,1]*k_*rg.uniform(1,1.35),t2)+np.outer(iv[:,2]*k_*.42,nn_)).tolist();df+=[[o+i for i in f] for f in if_];nb+=1
gmesh=bpy.data.meshes.new('gouttes');gmesh.from_pydata(dv,[],df)
for p in gmesh.polygons:p.use_smooth=True
def eau(t):
  g=t.nodes.new('ShaderNodeBsdfGlass');g.inputs['IOR'].default_value=1.33;g.inputs['Color'].default_value=(1,1,1,1);return g
EAU=mat('eau',eau);gmesh.materials.append(EAU);gout=bpy.data.objects.new('gouttes',gmesh);bpy.context.collection.objects.link(gout)
# --- verre moins parfait : épaisseur irrégulière, fines rayures, voile de sel vers le bas
t=G.node_tree;g_=[n for n in t.nodes if n.type=='BSDF_GLASS'][0];bu=[n for n in t.nodes if n.type=='BUMP'][0];bu.inputs['Strength'].default_value=.10
tc=t.nodes.new('ShaderNodeTexCoord');no_=[n for n in t.nodes if n.type=='TEX_NOISE'][0];t.links.new(tc.outputs['Object'],no_.inputs[0]);no_.inputs['Scale'].default_value=2.3;no_.inputs['Detail'].default_value=1
v=t.nodes.new('ShaderNodeTexNoise');v.inputs['Scale'].default_value=9;v.inputs['Detail'].default_value=8;t.links.new(tc.outputs['Object'],v.inputs[0]);sx=t.nodes.new('ShaderNodeSeparateXYZ');t.links.new(tc.outputs['Object'],sx.inputs[0])
mr=t.nodes.new('ShaderNodeMapRange');mr.inputs[1].default_value=.2;mr.inputs[2].default_value=-1.7;mr.inputs[3].default_value=0;mr.inputs[4].default_value=1;t.links.new(sx.outputs[2],mr.inputs[0])
vr=t.nodes.new('ShaderNodeMapRange');vr.inputs[1].default_value=.48;vr.inputs[2].default_value=.78;vr.inputs[3].default_value=0;vr.inputs[4].default_value=1;t.links.new(v.outputs[0],vr.inputs[0])
mm=t.nodes.new('ShaderNodeMath');mm.operation='MULTIPLY_ADD';mm.inputs[2].default_value=.03;t.links.new(vr.outputs[0],mm.inputs[0]);t.links.new(mr.outputs[0],mm.inputs[1])
dirt=t.nodes.new('ShaderNodeBsdfDiffuse');dirt.inputs[0].default_value=(.62,.52,.38,1);md=t.nodes.new('ShaderNodeMixShader');mc_=t.nodes.new('ShaderNodeMath');mc_.operation='MULTIPLY';mc_.inputs[1].default_value=.55;t.links.new(mm.outputs[0],mc_.inputs[0])
oN=[x for x in t.nodes if x.type=='OUTPUT_MATERIAL'][0];oldS=oN.inputs[0].links[0].from_socket;t.links.new(mc_.outputs[0],md.inputs[0]);t.links.new(oldS,md.inputs[1]);t.links.new(dirt.outputs[0],md.inputs[2]);t.links.new(md.outputs[0],oN.inputs[0])
# --- papier : fibres, plis, bords brunis
t=PM.node_tree;p=[n for n in t.nodes if n.type=='BSDF_PRINCIPLED'][0];p.inputs['Subsurface Weight'].default_value=0
tn=[n for n in t.nodes if n.type=='TEX_NOISE'][0];tn.inputs['Scale'].default_value=2.2;tn.inputs['Detail'].default_value=9
r=[n for n in t.nodes if n.type=='VALTORGB'][0];r.color_ramp.elements[0].position=.34;r.color_ramp.elements[1].position=.66;r.color_ramp.elements[0].color=(.80,.62,.33,1);r.color_ramp.elements[1].color=(.93,.77,.47,1)
fi=t.nodes.new('ShaderNodeTexNoise');fi.inputs['Scale'].default_value=26;fi.inputs['Detail'].default_value=7;bp=t.nodes.new('ShaderNodeBump');bp.inputs['Strength'].default_value=.22;bp.inputs['Distance'].default_value=.03;t.links.new(fi.outputs[0],bp.inputs['Height']);t.links.new(bp.outputs[0],p.inputs['Normal'])
# --- grains
NG=230000;q=rg.random(NG*2);r_,z_=surf(po,so,None,q);keep=rg.random(NG*2)<r_/.70;q,r_,z_=q[keep][:NG],r_[keep][:NG],z_[keep][:NG];n=len(q);ri,zi=surf(pi_,si,1,q);w=rg.random(n);r_=r_*w+ri*(1-w);z_=z_*w+zi*(1-w);th=rg.random(n)*2*math.pi
P0=np.c_[r_*np.cos(th),r_*np.sin(th),z_];B_=np.array(base(0));noise=lambda x,y,z:.5*np.sin(5.1*x+1.3*np.sin(3.7*z)+1)*np.sin(4.3*y+2.1*z)+.3*np.sin(9.7*x+7.9*z+2)*np.sin(8.3*y-5.1*z)
fr=P0[:,2]+.30*noise(*P0.T)-.22*P0[:,0];front=lambda f:mix(2.5,-2.2,ss(f,S0,S1)*.6+.4*span(f,S0,S1))
fs_=np.arange(S0-1,S1+2);hs=np.array([front(f) for f in fs_]);rel=np.interp(-fr,-hs,fs_)
ma_=rg.random(n);jit=rg.normal(size=(n,3));W0=P0@B_[:3,:3].T+B_[:3,3];tomb=rg.random(n)<.22
def chemin(t):
  w=W0;sp=(.5+1.1*ma_)*np.where(tomb,.25,1);a=1-np.exp(-1.6*t)
  x=w[:,0]+sp*(.9*t+2.3*t*t);y=w[:,1]+jit[:,1]*.22*t*(1+2*t)-.35*t*t;z=w[:,2]+.45*a*np.sin(2.2*w[:,0]+3.1*t+w[:,2]*1.4)+.65*t*np.sin(1.7*w[:,2]+2.3*t+ma_*1.2)*.8-.55*t*t*(ma_-.35)
  z=np.where(tomb,w[:,2]+.05*a*np.sin(9*w[:,0])-2.6*t*t,z);x+=.16*a*np.sin(6*z+4*t)*~tomb;y+=.3*a*np.cos(3*w[:,0]+2.2*t+w[:,2]*3)*np.where(tomb,.2,1)
  p=np.c_[x,y,z]+jit*.025*a[:,None];so_=SOL+relief(p[:,0],p[:,1])+.003;return p,so_
TL=np.full(n,99.)   # instant où chaque grain touche le sol : il y reste
for t_ in np.arange(.04,4.6,.04):
  p,so_=chemin(np.full(n,t_));m=(p[:,2]<so_)&(TL>90);TL[m]=t_
VOLE=rg.random(n)<.45   # une part des grains tombés est reprise par le vent
def grains(f):
  t=np.maximum(0,(f-rel)/FPS)*.86;p,so_=chemin(np.minimum(t,TL));low=p[:,2]<so_;p[low,2]=so_[low];p[(f<rel)|(VOLE&(t>TL))]=(0,-60,0);return p
gm=bpy.data.meshes.new('grains');gm.from_pydata([(0,0,0)]*n,[],[]);go_=bpy.data.objects.new('grains',gm);bpy.context.collection.objects.link(go_)
at=gm.attributes.new('ray','FLOAT','POINT');at.data.foreach_set('value',(.0030+.0062*rg.random(n)**3).astype(np.float32));cl=gm.attributes.new('ton','FLOAT','POINT');cl.data.foreach_set('value',rg.random(n).astype(np.float32))
def ms_(t):
  p=t.nodes.new('ShaderNodeBsdfPrincipled');p.inputs['Roughness'].default_value=.5;a=t.nodes.new('ShaderNodeAttribute');a.attribute_name='ton';r=t.nodes.new('ShaderNodeValToRGB');e=r.color_ramp.elements;e[0].color=(.42,.26,.12,1);e[1].color=(1,.92,.74,1);m=e.new(.5);m.color=(.95,.68,.32,1);t.links.new(a.outputs['Fac'],r.inputs[0]);t.links.new(r.outputs[0],p.inputs['Base Color']);t.links.new(r.outputs[0],p.inputs['Emission Color']);p.inputs['Emission Strength'].default_value=.18;return p
SM=mat('sable',ms_);gm.materials.append(SM)
ng=bpy.data.node_groups.new('g','GeometryNodeTree');ng.interface.new_socket('G',in_out='INPUT',socket_type='NodeSocketGeometry');ng.interface.new_socket('G',in_out='OUTPUT',socket_type='NodeSocketGeometry')
a=ng.nodes.new('NodeGroupInput');b=ng.nodes.new('NodeGroupOutput');c=ng.nodes.new('GeometryNodeMeshToPoints');d=ng.nodes.new('GeometryNodeInputNamedAttribute');d.data_type='FLOAT';d.inputs[0].default_value='ray';e=ng.nodes.new('GeometryNodeSetMaterial');e.inputs['Material'].default_value=SM
ng.links.new(a.outputs[0],c.inputs['Mesh']);ng.links.new(d.outputs[0],c.inputs['Radius']);ng.links.new(c.outputs[0],e.inputs['Geometry']);ng.links.new(e.outputs[0],b.inputs[0]);go_.modifiers.new('g','NODES').node_group=ng
# --- verre et gouttes mangés par le même front
HS=[]
def mange(M):
  t=M.node_tree;nn=t.nodes;ll=t.links;tc=nn.new('ShaderNodeTexCoord');sx=nn.new('ShaderNodeSeparateXYZ');ll.new(tc.outputs['Object'],sx.inputs[0]);X,Y,Z=sx.outputs
  def mth(op,a,b=None,c=None):
    m=nn.new('ShaderNodeMath');m.operation=op
    for i,v in enumerate((a,b)):
      if v is None:continue
      if isinstance(v,(int,float)):m.inputs[i].default_value=v
      else:ll.new(v,m.inputs[i])
    return m.outputs[0]
  ad=lambda *v:v[0] if len(v)==1 else mth('ADD',v[0],ad(*v[1:]));mu=lambda a,b:mth('MULTIPLY',a,b);si_=lambda a:mth('SINE',a)
  no=ad(mu(mu(si_(ad(mu(X,5.1),mu(si_(mu(Z,3.7)),1.3),1.)),si_(ad(mu(Y,4.3),mu(Z,2.1)))),.5),mu(mu(si_(ad(mu(X,9.7),mu(Z,7.9),2.)),si_(ad(mu(Y,8.3),mu(Z,-5.1)))),.3))
  fx=ad(Z,mu(no,.30),mu(X,-.22));gt=nn.new('ShaderNodeMath');gt.operation='GREATER_THAN';ll.new(fx,gt.inputs[0]);HS.append(gt.inputs[1])
  o_=[x for x in nn if x.type=='OUTPUT_MATERIAL'][0];old=o_.inputs[0].links[0].from_socket;tr=nn.new('ShaderNodeBsdfTransparent');mx=nn.new('ShaderNodeMixShader');ll.new(gt.outputs[0],mx.inputs[0]);ll.new(old,mx.inputs[1]);ll.new(tr.outputs[0],mx.inputs[2]);ll.new(mx.outputs[0],o_.inputs[0])
mange(G);mange(EAU)
CD=S0+16
def ck(f):
  if f<CD:return base(f)
  t=(f-CD)/FPS;return Tr((1.6*t*t+.75*t,-.5*t,.35*t-3.2*t*t))@base(CD)@Tr((0,0,1.9))@Rot(140*t,'Y')@Tr((0,0,-1.9))
def roll(f):
  u=ss(f,S1-24,UN);return Tr((.16,.05,-.38+.75*u))@Euler((.03,.13,.6+1.2*u)).to_matrix().to_4x4()
MF=base(UN-6)@roll(UN-6)
def fin(M0,f,a,b,c):
  U=(LEN-.02)*ss(f,b,c-4)**1.15;p=ss(f,a,b+8);q=ss(f,b-4,c+2);m=M0@Rot(90,'Y');sc=m.to_scale().x
  loc=M0.to_translation().lerp(Vector((0,-.6,CZ-.25)),p).lerp(Vector((0,Y1+2.5,CZ)),q**1.25)
  e=Euler((R(4*(1-q)),0,R(-5*(1-q)))).to_quaternion();q0=m.to_quaternion()
  if q0.dot(e)<0:e=-e
  return U,Tr(loc)@q0.slerp(e,p).to_matrix().to_4x4()@Sc(mix(sc,1,p))@Tr((0,rout(U),U*.5))
def sp(f):return (0,frompose(base(f)@roll(f))) if f<=UN-6 else fin(MF,f,UN-6,UN,FULL)
SG=S0+44
for f in range(-1,N+1):
  key(whole,base(f),f);key(gout,base(f),f);key(cork,ck(f),f);key(sheet,sp(f)[1],f)
  g=ss(f,S0+18,S1+8);key(tas,Tr((0,0,SOL+.03-.10*(1-g)))@Matrix.Diagonal((1,1,max(.001,g),1)),f)
  for i,t_ in enumerate(strings):
    u=max(0,(f-SG)/FPS);g=min(f,SG);zz=.3*u-2*u*u;key(t_,Tr((1.8*u*u+.3*u*(i+1),-u*.6,max(-1.0,zz)))@base(g)@roll(g)@strloc[i]@Rot(160*u,'X'),f)
vis(whole,-1,S1+2);vis(gout,-1,S1+2)
def step(f):
  MER[0].default_value=f*.022
  setsheet(sp(f)[0]);h=front(f) if f>=S0 else 9
  for x in HS:x.default_value=h
  gm.vertices.foreach_set('co',grains(min(f,N)).astype(np.float32).ravel());gm.update();go_.hide_render=f<S0;tas.hide_render=f<S0+19
  PF.data.energy=330*ss(f,UN-8,UN+20);heart(0,(0,0,0));y=cy(f);cam.location=(0,y,CZ);cam.rotation_euler=(R(90),0,0);cam.data.lens=LENS
  sy=sheet.matrix_world.translation.y if f>UN-6 else 0;cam.data.dof.focus_distance=max(1.2,min(sy,0)-y);cam.data.dof.aperture_fstop=.36
if __name__=='__main__':
  for f in(-2,N+2):cam.location=(0,Y1,CZ)
  main(N,step)

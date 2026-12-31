# post.py <images> <sortie> <image où le papier couvre tout, 157> <nombre d'images, 178>
import sys,os
import numpy as np
from PIL import Image,ImageFilter
from multiprocessing import Pool
A,B,j0=sys.argv[1],sys.argv[2],int(sys.argv[3]);N=int(sys.argv[4]);W,H=720,1280;os.makedirs(B,exist_ok=True);J=np.array([242,224,180],np.float32)/255
def one(k):
  rng=np.random.default_rng(k);q=f'{A}/{k:04d}.png';x=np.asarray((Image.open(q) if os.path.exists(q) else Image.new('RGB',(9,16),(242,224,180))).convert('RGB').resize((W,H),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2,45,2))).astype(np.float32)/255
  hi=Image.fromarray((np.clip((x-.86)/.14,0,1)*255).astype('uint8')).resize((W//2,H//2));p=np.clip((k-j0)/9,0,1);p=p*p*(3-2*p);w=1-np.clip((k-j0+12)/10,0,1)
  if w>0:x=1-(1-x)*(1-w*sum(np.asarray(hi.filter(ImageFilter.GaussianBlur(r)).resize((W,H),Image.BILINEAR)).astype(np.float32)/255*v for r,v in((4,.10),(18,.10))))
  x=x+rng.normal(size=(H,W,1))*.010*w;x=x*(1-p)+J*p;x+=(rng.random((H,W,1))-.5)/255*(p<1)
  Image.fromarray((x.clip(0,1)*255+.5).astype('uint8')).save(f'{B}/{k:04d}.png',compress_level=1)
if __name__=='__main__':
  with Pool(4) as q:q.map(one,range(N))

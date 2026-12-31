# Halo des lumières, puis fondu exact vers le jaune de l'app. python post.py <images> <sortie>
import sys,glob,os
import numpy as np
from PIL import Image,ImageFilter
a,b=sys.argv[1:3];os.makedirs(b,exist_ok=True)
fs=sorted(glob.glob(a+'/*.png'));n=int(os.path.basename(fs[-1])[:4])+1
rng=np.random.default_rng(1)
for f in fs:
  k=int(os.path.basename(f)[:4]);im=Image.open(f).convert('RGB');x=np.asarray(im).astype(np.float32)/255
  hi=Image.fromarray((np.clip((x-.78)/.22,0,1)*255).astype('uint8'))
  g=sum(np.asarray(hi.filter(ImageFilter.GaussianBlur(r))).astype(np.float32)/255*w for r,w in((6,.22),(22,.2),(60,.16)))
  w=1-np.clip((k-86)/10,0,1) # la feuille seule n'a pas besoin de halo
  x=1-(1-x)*(1-np.clip(g*w,0,1))
  p=np.clip((k-97)/8,0,1);p=p*p*(3-2*p);x=x*(1-p)+np.array([255,212,71],np.float32)/255*p
  x=x+(rng.random(x.shape[:2])[...,None]-.5)*1.6/255*(1-p) # contre les paliers du dégradé
  Image.fromarray((x.clip(0,1)*255+.5).astype('uint8')).save(f'{b}/{k:04d}.png',compress_level=1)

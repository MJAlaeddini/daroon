import numpy as np,cv2,sys,os,glob
from multiprocessing import Pool
cv2.setNumThreads(1)
R=os.environ['STONES_WORK'].rstrip('/')+'/'
N=1280
lin=lambda a:np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
srgb=lambda a:np.where(a<=.0031308,a*12.92,1.055*np.clip(a,0,None)**(1/2.4)-.055)
G=lambda a,s:cv2.GaussianBlur(a,(0,0),s)
# id: exposure, saturation, bloom, target size (fraction of canvas for the longest side), y shift
CFG={'06-longing':(1.45,1.28,.26,.74),'07-sadness':(1.8,1.2,.28,.80),'08-hurt':(1.65,1.25,.26,.74),'09-fear':(1.4,1.25,.26,.74),
'10-worry':(1.55,1.3,.26,.78),'11-confusion':(1.3,1.25,.26,.80),'12-anger':(1.6,1.15,.32,.76)}
def flow_smooth(img,L,mask):
    """average along the edge direction: folds become one clean stroke, never blurred across"""
    g=cv2.cvtColor(img.astype(np.float32),cv2.COLOR_RGB2GRAY); g=np.log(g+.01)
    gx=cv2.Scharr(G(g,1.2),cv2.CV_32F,1,0); gy=cv2.Scharr(G(g,1.2),cv2.CV_32F,0,1)
    a,b,c=G(gx*gx,5),G(gx*gy,5),G(gy*gy,5)
    th=.5*np.arctan2(2*b,a-c)+np.pi/2; tx,ty=np.cos(th).astype(np.float32),np.sin(th).astype(np.float32)
    coh=np.sqrt((a-c)**2+4*b*b)/(a+c+1e-6)
    h,w=g.shape; X,Y=np.meshgrid(np.arange(w,dtype=np.float32),np.arange(h,dtype=np.float32))
    acc=img.copy().astype(np.float32); W=np.ones((h,w,1),np.float32)
    for sgn in(1,-1):
        px,py=X.copy(),Y.copy(); dx,dy=tx*sgn,ty*sgn
        for k in range(1,L+1):
            px+=dx;py+=dy
            nx=cv2.remap(tx,px,py,1);ny=cv2.remap(ty,px,py,1); s=np.where(nx*dx+ny*dy<0,-1,1).astype(np.float32); n=np.sqrt(nx*nx+ny*ny)+1e-6
            dx,dy=nx*s/n,ny*s/n
            wt=np.exp(-.5*(k/(L*.5))**2); acc+=wt*cv2.remap(img.astype(np.float32),px,py,1,borderMode=cv2.BORDER_REPLICATE); W+=wt
    sm=acc/W; m=np.clip((coh-.25)/.4,0,1)[...,None]
    return img*(1-m)+sm*m
def field(o,sig=7):
    g=np.log(G(o.max(2),1.5)+.012); gx=cv2.Scharr(g,cv2.CV_32F,1,0); gy=cv2.Scharr(g,cv2.CV_32F,0,1)
    a,b,c=G(gx*gx,sig),G(gx*gy,sig),G(gy*gy,sig); A,B,C=G(gx*gx,30),G(gx*gy,30),G(gy*gy,30)
    a,b,c=a+.25*A,b+.25*B,c+.25*C
    return a-c,2*b
def veils(o,mask,seed,count=26):
    """silk: folded ribbons of fine strands carried along the painting's own folds"""
    rng=np.random.default_rng(seed); ca,sa=field(o); D=cv2.distanceTransform((mask>.5).astype(np.uint8),2,5)
    L=G(o.max(2),6); pr=(L*(D>30)).ravel(); pr=pr/pr.sum(); acc=np.zeros(N*N,np.float64)
    def dirn(x,y,dx,dy):
        xi=np.clip(x,0,N-1).astype(int); yi=np.clip(y,0,N-1).astype(int); th=.5*np.arctan2(sa[yi,xi],ca[yi,xi])+np.pi/2
        tx,ty=np.cos(th),np.sin(th); s=np.where(tx*dx+ty*dy<0,-1,1); return tx*s,ty*s
    n=2600
    for j in range(count):
        i=rng.choice(N*N,p=pr); cx,cy=i%N,i//N; w=rng.uniform(26,95); ln=int(rng.uniform(230,520)); amp=rng.uniform(.5,1)
        q=rng.random(n); fold=.5-.5*np.cos(np.pi*q)           # strands crowd at both hems, as in a turned sheet
        fib=1+.5*np.sin(fold*rng.uniform(30,70)+rng.random()*6)*rng.uniform(.3,1)
        t0=dirn(np.array([cx]),np.array([cy]),1.,0.); nx,ny=-t0[1][0],t0[0][0]
        for sg in(1,-1):
            x=cx+nx*(fold-.5)*w; y=cy+ny*(fold-.5)*w; dx=np.full(n,t0[0][0]*sg); dy=np.full(n,t0[1][0]*sg)
            for k in range(ln//2):
                ux,uy=dirn(x,y,dx,dy); dx=dx*.86+ux*.14; dy=dy*.86+uy*.14; m=np.sqrt(dx*dx+dy*dy)+1e-6; dx/=m; dy/=m
                if k or sg<0: x+=dx*2; y+=dy*2
                xi=(x+2*rng.random(n)-1).astype(int); yi=(y+2*rng.random(n)-1).astype(int)
                ok=(xi>=0)&(yi>=0)&(xi<N)&(yi<N); f=(1-(2*k/ln))**1.4*amp
                acc+=np.bincount((yi*N+xi)[ok],(fib*f/w)[ok],N*N)
    v=G(acc.reshape(N,N).astype(np.float32),.8); return v/np.percentile(v[mask>.5],99)*G((mask>.5).astype(np.float32),1.2)
def run(f):
    n=os.path.basename(f)[:-4]; a=cv2.cvtColor(cv2.imread(f),cv2.COLOR_BGR2RGB).astype(np.float32)/255
    big=int(n[:2])<=5 or int(n[:2])>=26
    h,w,_=a.shape; l=lin(a).astype(np.float32)
    e=max(3,int(min(h,w)*.012))
    ring=np.concatenate([l[:e].reshape(-1,3),l[-e:].reshape(-1,3),l[:,:e].reshape(-1,3),l[:,-e:].reshape(-1,3)])
    bg=np.percentile(ring,60 if not big else 50,axis=0); l=np.clip(l-bg*1.04,0,None)
    lum=l.max(2); sil=G((G(lum,2)>({'09':.014,'20':.03,'23':.03,'24':.03}.get(n[:2],.006) if not big else .02)).astype(np.float32),1)
    k=(sil>.5).astype(np.uint8); nc,lab,st,_=cv2.connectedComponentsWithStats(k); i=1+np.argmax(st[1:,4]); body=(lab==i).astype(np.uint8)
    body=cv2.morphologyEx(body,cv2.MORPH_CLOSE,np.ones((9,9),np.uint8)); x,y,bw,bh=st[i,:4]
    if n in CFG:
        el=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(35,35)); pd=cv2.copyMakeBorder(body,40,40,40,40,cv2.BORDER_CONSTANT)
        pd=cv2.morphologyEx(pd,cv2.MORPH_OPEN,el); pd=(G(pd.astype(np.float32),4)>.62).astype(np.uint8); body=cv2.erode(pd,np.ones((3,3),np.uint8))[40:-40,40:-40]
    if not big:
        l=flow_smooth(l,14,None); l=flow_smooth(l,8,None)
        bm=G(cv2.erode(body,np.ones((3,3),np.uint8)).astype(np.float32),1.2)[...,None]
        ed=np.ones((h,w),np.float32); r=int(min(h,w)*(.2 if n[:2] in('20','23','24') else .1))
        rx=np.minimum(np.arange(w),np.arange(w)[::-1]);ry=np.minimum(np.arange(h),np.arange(h)[::-1]); ed=np.clip(np.minimum(rx[None],ry[:,None])/r,0,1).astype(np.float32); ed=(ed*ed*(3-2*ed))[...,None]
        if n in CFG: l=l*bm
        elif n[:2] in('20','23','24'):
            t=lambda v:v*v*(3-2*v)
            ed=(t(np.clip(np.arange(h)/(h*.2),0,1))[:,None]*t(np.clip(rx/(w*.025),0,1))[None]*t(np.clip(np.arange(h)[::-1]/(h*.025),0,1))[:,None]).astype(np.float32)[...,None]
            l=l*np.maximum(ed,np.clip(G((G(l.max(2),2)>.16).astype(np.float32),16)*1.6,0,1)[...,None])
        else: l=np.maximum(l*bm,G(l,5)*ed)
    ex,sa,bl,sz=CFG.get(n,(1.18,1.08,.18,.78) if not big else (1,1,0,0))
    if big: s=N/w; cx,cy=w/2,h/2
    else: s=N*sz/max(bw,bh); cx,cy=x+bw/2,y+bh/2
    M=np.float32([[s,0,N/2-cx*s],[0,s,N/2-cy*s]])
    o=np.clip(cv2.warpAffine(l,M,(N,N),flags=cv2.INTER_CUBIC),0,None)
    if not big:
        mk=cv2.warpAffine(G(body.astype(np.float32),2),M,(N,N),flags=cv2.INTER_LINEAR)
        mine=n in CFG; Y=(o@np.float32([.2126,.7152,.0722]))[...,None]; o=np.clip(Y+(o-Y)*sa,0,None)*ex
        L=o.max(2,keepdims=True); d=np.clip((L-G(L[...,0],2.5)[...,None])/(L+.02),0,.5); o=o*(1+d*(1.5 if mine else .7))
        if mine:
            base=G(o,9); bL=base.max(2,keepdims=True)+1e-4; hue=base/bL; hue=hue**1.25
            v=np.clip(veils(o,mk,int(n[:2])),0,1.6)[...,None]
            o=o*(1+.30*v)+hue*v*(.030+.20*bL)*np.clip(1-bL,.2,1)
            D=cv2.distanceTransform((mk>.5).astype(np.uint8),2,5); D=G(D,.7)[...,None]; inb=np.clip(G((mk>.5).astype(np.float32),1.)[...,None],0,1)
            far=cv2.warpAffine(base,np.float32([[1,0,0],[0,1,0]]),(N,N)); wide=G(o,26)/(G((mk>.5).astype(np.float32),26)[...,None]+.05); wh=wide/(wide.max(2,keepdims=True)+1e-4)
            o=o+inb*wh*(.17*np.exp(-D/2.2)+.055*np.exp(-D/15))
        o=o+bl*(.40*G(o,7)+.35*G(o,26)+.25*G(o,80))
        p=o.max(2,keepdims=True); q=np.where(p<.55,p,.55+.45*(1-np.exp(-(p-.55)/.45))); o=o*q/(p+1e-6)
        fine=np.clip((p-G(p[...,0],9)[...,None])/(p+.05),0,.5)*np.clip((p-.35)/.6,0,1)     # only a fold's own crest goes white
        hot=np.clip(fine*1.5+np.clip((p-1.1)/2.5,0,.35),0,.7); o=o*(1-hot)+q*hot
    edge=np.minimum(np.minimum(np.arange(N),np.arange(N)[::-1])[None],np.minimum(np.arange(N),np.arange(N)[::-1])[:,None])
    o*=np.clip(edge/60,0,1)[...,None]
    v=srgb(np.clip(o,0,1)); rng=np.random.default_rng(1); v=np.clip(v*255+(rng.random(v.shape)-.5)*(v>.004),0,255)
    cv2.imwrite(R+'fin/'+n+'.png',(v+.5).astype(np.uint8)[...,::-1]); return n,(x,y,bw,bh),bg.round(4).tolist()
if __name__=='__main__':
    P=R+'pack/darun/stones/'; fs=[]
    for f in sorted(glob.glob(P+'*.png')):
        b=os.path.basename(f); u=R+'up/'+b; fs.append(u if os.path.exists(u) else f)
    if len(sys.argv)>1: fs=[f for f in fs if os.path.basename(f)[:2] in sys.argv[1:]]
    with Pool(4) as p:
        for r in p.imap(run,fs): print(*r)

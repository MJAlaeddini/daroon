import numpy as np,cv2,sys,os,glob
from multiprocessing import Pool
cv2.setNumThreads(1); R=os.environ['STONES_WORK'].rstrip('/')+'/'; N=1280
G=lambda a,s:cv2.GaussianBlur(a,(0,0),s)
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
TH={'01':.20,'02':.24,'03':.24,'04':.17,'05':.26,'26':.20,'27':.15,'20':.12,'23':.16,'24':.17,'17':.12,'25':.15,'14':.10,'22':.10,'13':.10}
TRACE={'01':(640,600),'02':(640,700),'15':(640,640),'17':(640,740),'20':(640,760),'23':(660,740),'24':(640,700),'18':(640,640),'19':(640,640),'22':(640,640),'14':(640,640),'26':(640,640)}
def P(t): v=list(map(int,t.replace(',',' ').split())); return np.float32(v).reshape(-1,2)
GUIDE={'02':P('662 122 700 160 760 225 830 310 930 420 1005 550 1038 690 1010 820 930 950 800 1045 630 1082 480 1050 340 960 245 830 207 680 235 540 320 410 440 305 560 235 625 180'),
'14':P('760 172 850 185 910 215 970 290 1020 360 1050 440 1110 540 1135 670 1120 790 1060 910 950 1020 830 1080 720 1098 620 1098 560 1108 440 1086 330 1040 250 975 200 895 165 800 145 690 170 570 240 450 340 340 470 240 620 185'),
'17':P('145 480 170 425 230 410 285 408 282 380 310 345 370 328 450 348 540 350 590 322 640 255 700 218 760 212 820 235 860 300 910 375 990 415 1060 410 1110 425 1135 465 1120 520 1075 580 1050 690 1010 800 940 900 830 980 730 1040 630 1068 530 1040 440 1000 370 955 285 850 255 740 240 630 190 560 150 510'),
'20':P('905 300 925 350 960 430 1030 490 1095 570 1120 660 1138 760 1115 860 1060 940 960 985 850 1020 720 1015 600 1022 480 990 330 965 220 920 165 860 142 760 170 680 230 600 310 510 410 480 500 445 570 435 640 447 700 425 780 375 860 350 890 325'),
'23':P('962 245 985 310 1020 385 1080 440 1125 510 1135 600 1125 650 1135 720 1110 810 1060 880 1010 925 960 1000 880 1030 800 1020 740 1000 680 1040 590 1068 500 1060 430 1010 360 960 250 930 180 860 145 790 160 720 188 640 195 560 220 480 290 420 380 385 450 340 540 318 620 325 690 335 760 322 850 298 920 272'),
'24':P('900 215 925 250 935 310 970 385 1040 460 1100 550 1125 640 1137 740 1120 840 1080 920 1030 980 960 1040 860 1080 720 1095 590 1080 450 1050 320 1000 230 930 170 840 145 750 160 670 175 590 180 510 230 430 310 360 400 310 520 297 600 305 670 298 760 268 830 230 870 215')}
def guided(L,g,c):
    """snap a hand-placed outline to the lit rim, moving each point only along its own normal"""
    from scipy.interpolate import splprep,splev
    from scipy.ndimage import gaussian_filter1d
    k=int(np.argmin(g[:,1])); g=np.roll(g,-k,0); q=np.vstack([g,g[:1]]); tck,u=splprep(q.T,s=len(q)*6,k=3); A=1600; x,y=[np.asarray(v) for v in splev(np.linspace(0,1,A),tck)]
    tx,ty=np.gradient(x),np.gradient(y); m=np.hypot(tx,ty)+1e-6; nx,ny=ty/m,-tx/m; off=np.arange(-24,25,dtype=np.float32)
    X=(x[:,None]+nx[:,None]*off).astype(np.float32); Y=(y[:,None]+ny[:,None]*off).astype(np.float32); V=cv2.remap(L,X,Y,1); f=lambda k:cv2.blur(V,(k,1))
    sc=np.clip((cv2.blur(V,(3,1))-f(13))/(f(13)+.05),0,.5)*2+np.clip((np.roll(f(7),5,1)-np.roll(f(7),-5,1))/(np.roll(f(7),5,1)+np.roll(f(7),-5,1)+.08),-.2,.6)*2; sc-=.0004*off**2; sc[:,:4]-=1; sc[:,-4:]-=1
    sc=cv2.GaussianBlur(sc,(0,0),sigmaX=.6,sigmaY=3); W=len(off); cost=sc[0].copy(); bk=np.zeros((A,W),int)
    for i in range(1,A):
        st=np.stack([np.r_[-9e9,cost[:-1]]-.12,cost,np.r_[cost[1:],-9e9]-.12]); a=st.argmax(0); bk[i]=np.array([-1,0,1])[a]; cost=st.max(0)+sc[i]
    j=int(cost.argmax()); o=np.zeros(A)
    for i in range(A-1,-1,-1): o[i]=off[j]; j+=bk[i][j] if i else 0
    w=np.minimum(np.arange(A),np.arange(A)[::-1])/40; o=gaussian_filter1d(o,5)*np.clip(w,0,1)+1.2
    pts=np.stack([x+nx*o,y+ny*o],1); m=np.zeros(L.shape,np.uint8); cv2.fillPoly(m,[np.round(pts*16).astype(np.int32)],1,shift=4); return m
def trace(L,c,pen=.06,circle=False):
    """the silhouette as the best closed path round the stone: a lit rim with nothing but smooth glow beyond it"""
    A=1080; R1=690; th=np.arange(A)*2*np.pi/A; rr=np.arange(150,R1,dtype=np.float32)
    X=(c[0]+np.cos(th)[:,None]*rr).astype(np.float32); Y=(c[1]+np.sin(th)[:,None]*rr).astype(np.float32)
    P=cv2.remap(L,X,Y,1); f=lambda k:cv2.blur(P,(k,1))
    rid=(cv2.blur(P,(3,1))-f(13))/(f(13)+.05); rid=np.clip(cv2.GaussianBlur(rid,(0,0),sigmaX=.6,sigmaY=1.2),0,.6)
    q=f(9); step=(np.roll(q,7,1)-np.roll(q,-7,1))/(np.roll(q,7,1)+np.roll(q,-7,1)+.08); step[:,:9]=0; step[:,-9:]=0
    beyond=np.zeros_like(rid); m=np.zeros(A)
    for j in range(rid.shape[1]-1,-1,-1): beyond[:,j]=m; k=min(j+9,rid.shape[1]-1); m=np.maximum(m,rid[:,k])
    sc=rid*2.2+np.clip(step,-.2,.6)*1.5-np.clip(beyond-.03,0,.5)*3.2
    K=7; W=sc.shape[1]; S2=np.vstack([sc,sc,sc]); cost=S2[0].copy(); bk=np.zeros(S2.shape,np.int8)
    for i in range(1,len(S2)):
        best=np.full(W,-1e9); arg=np.zeros(W,np.int8)
        for d in range(-K,K+1):
            v=np.full(W,-1e9)
            if d>=0: v[d:]=cost[:W-d]
            else: v[:d]=cost[-d:]
            v=v-pen*abs(d); u=v>best; best[u]=v[u]; arg[u]=d
        cost=best+S2[i]; bk[i]=arg
    j=int(cost.argmax()); path=np.zeros(len(S2),int)
    for i in range(len(S2)-1,-1,-1): path[i]=j; j-=int(bk[i][j])
    r0=rr[path[A:2*A]]+1.5
    if circle:
        x,y=c[0]+np.cos(th)*r0,c[1]+np.sin(th)*r0; w=np.ones(A)
        for _ in range(12):
            q=np.linalg.lstsq(np.c_[x,y,np.ones(A)]*w[:,None],(x*x+y*y)*w,rcond=None)[0]; cx,cy=q[0]/2,q[1]/2; R=np.sqrt(q[2]+cx*cx+cy*cy); w=1/(1+((np.hypot(x-cx,y-cy)-R)/3)**2)
        c=(cx,cy); r0=np.full(A,R+1.)
    else:
        from scipy.ndimage import median_filter,gaussian_filter1d
        md=median_filter(r0,61,mode='wrap'); r0=np.where(np.abs(gaussian_filter1d(r0,6,mode='wrap')-md)>26,r0,np.where(np.abs(r0-md)>4,md,r0)); r0=gaussian_filter1d(r0,1.5,mode='wrap')
    pts=np.stack([c[0]+np.cos(th)*r0,c[1]+np.sin(th)*r0],1)
    m=np.zeros(L.shape,np.uint8); cv2.fillPoly(m,[np.round(pts*16).astype(np.int32)],1,shift=4); return m
# heavy feelings must stay heavy by day: more glass, and wine instead of candy pink
DEEP={'12':(1.45,(.93,.80,.55)),'22':(1.35,(.93,.82,.62)),'08':(1.3,(.93,.90,.86)),'07':(1.3,(.92,.95,1)),'09':(1.25,(.92,.97,1)),'10':(1.2,(.96,.95,1)),'11':(1.12,(1,1,1)),'16':(1.2,(.95,.95,1)),'21':(1.2,(.95,.96,1)),'13':(1.35,(.92,.92,.95)),'19':(1.12,(.97,.95,.9)),'20':(1.15,(.97,.97,1)),'17':(1.1,(1,.95,.9)),'06':(1.12,(.97,.97,1))}
def run(f):
    n=os.path.basename(f)[:-4]; a=cv2.imread(f)[...,::-1].astype(np.float32)/255; L=a.max(2)
    m=(G(L,1.5)>TH.get(n[:2],.11)).astype(np.uint8)
    m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,cv2.getStructuringElement(2,(41,41))); inv=(1-m).astype(np.uint8); nc,lab,st,_=cv2.connectedComponentsWithStats(inv); m=(lab!=lab[0,0]).astype(np.uint8)
    nc,lab,st,_=cv2.connectedComponentsWithStats(m); m=(lab==1+np.argmax(st[1:,4])).astype(np.uint8); m=cv2.morphologyEx(m,cv2.MORPH_OPEN,cv2.getStructuringElement(2,(15,15)))
    from skimage.segmentation import watershed
    lg=G(np.log(L+.035),1.6); gr=np.hypot(cv2.Scharr(lg,cv2.CV_32F,1,0),cv2.Scharr(lg,cv2.CV_32F,0,1))
    ins=cv2.erode(m,cv2.getStructuringElement(2,(71,71))); out=1-cv2.dilate(m,cv2.getStructuringElement(2,(61,61))); mk=np.zeros(m.shape,np.int32); mk[ins>0]=2; mk[out>0]=1
    m=(watershed(gr,mk)==2).astype(np.uint8); m=cv2.morphologyEx(m,cv2.MORPH_OPEN,cv2.getStructuringElement(2,(9,9)))
    if n[:2] in GUIDE: m=guided(G(L,.8),GUIDE[n[:2]],None)
    elif n[:2] in TRACE: m=trace(G(L,.8),TRACE[n[:2]],.10 if n[:2] in('20','23','24','17') else .06,n[:2] in('01','26'))
    m=(G(m.astype(np.float32),2.5)>.42).astype(np.float32); D=cv2.distanceTransform(m.astype(np.uint8),2,5); M=G(m,1.1)
    cv2.imwrite(R+'mask/'+n+'.png',(m*255).astype(np.uint8))
    # colour of the glass: the painting's own hue, evened a little so dark folds keep their tint
    sm=G(a*m[...,None],5)/(G(m,5)[...,None]+1e-3); wide=G(a*m[...,None],40)/(G(m,40)[...,None]+1e-3)
    c=a*.55+sm*.45+wide*.12; h=c/(c.max(2,keepdims=True)+1e-3); g=h.mean(2,keepdims=True); h=np.clip(g+(h-g)*.98,0.02,1)*.93+.07
    kd,kh=DEEP.get(n[:2],(1,(1,1,1))); h=h*np.float32(kh)
    Ls=G(L,2.2); lo=np.percentile(Ls[m>0],4); hi=np.percentile(Ls[m>0],97); t=np.clip((Ls-lo)/(hi-lo),0,1)
    # density: thin veils tint faintly, gathered folds carry the full colour
    dens=.17+.80*t**1.05+.10*np.exp(-D/70)
    ridge=np.clip((L-G(L,3.5))/(L+.06),0,.4)/.4; band=np.clip((L-G(L,18))/(L+.08),0,.5)/.5
    # each fold gets its own soft shade beside the lit crest: this is what gives volume on paper
    shade=np.clip((G(L,7)-L)/(G(L,7)+.05),0,.5)
    dens=dens+.75*shade+.38*np.exp(-D/2.6)+.24*np.exp(-D/20)
    T=np.exp(-(1-h)*dens[...,None]*1.75*kd-.05*dens[...,None])          # light that gets through
    core=ss(.72,1.02,G(L,5)); w=np.clip(.80*ridge**.8*ss(.25,.8,L)+.42*band*ss(.35,.9,L)+.35*core,0,.95)*M
    warm=h*.12+.88; T=T*(1-w[...,None])+warm*w[...,None]
    # as straight alpha over any light ground: coverage from how much light the glass takes or adds
    cov=np.clip(1.05-T.min(2)*.95,0,1); cov=np.clip(np.maximum(cov,w)*1.05,0,.97)*M
    paper=np.float32([.965,.945,.93]); goal=T*paper*(1-w[...,None])+T*w[...,None]
    col=np.clip((goal-paper*(1-cov[...,None]))/(cov[...,None]+1e-3),0,1)
    # a breath of its colour on the page under it
    sh=np.roll(G(m,34),26,0)*(1-M); hal=sh*.30; hc=np.clip(wide_col(a,m),0,1)
    gl=G(L,6)*(1-M)*.55; hc=(hc*hal[...,None]+np.clip(a/(L[...,None]+.02),0,1)*gl[...,None])/((hal+gl)[...,None]+1e-4); hal=np.clip(hal+gl,0,.6)
    A=cov+hal*(1-cov); C=(col*cov[...,None]+hc*(hal*(1-cov))[...,None])/(A[...,None]+1e-4)
    cv2.imwrite(R+'day/'+n+'.png',(np.clip(np.dstack([C[...,::-1],A]),0,1)*255+.5).astype(np.uint8))
def wide_col(a,m):
    c=G(a*m[...,None],70)/(G(m,70)[...,None]+1e-3); h=c/(c.max(2,keepdims=True)+1e-3); return h*.86
if __name__=='__main__':
    fs=sorted(glob.glob(R+'fin/*.png'))
    if len(sys.argv)>1: fs=[f for f in fs if os.path.basename(f)[:2] in sys.argv[1:]]
    with Pool(4) as p: p.map(run,fs)
    from PIL import Image
    fs=sorted(glob.glob(R+'day/*.png')); im=Image.new('RGB',(7*300,4*300),(246,241,237))
    for i,f in enumerate(fs):
        a=Image.open(f).resize((300,300),3); im.paste(a,(i%7*300,i//7*300),a)
    im.save(R+'w/day.png')

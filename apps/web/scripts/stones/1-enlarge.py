import ncnn,numpy as np,sys,os,time
from PIL import Image
M=os.environ['ESRGAN_MODEL']  # path without extension: realesrgan-x4plus.{param,bin}
net=ncnn.Net(); net.opt.num_threads=1; net.load_param(M+'.param'); net.load_model(M+'.bin')
def run(a):
    keep=np.ascontiguousarray(a.transpose(2,0,1),np.float32); m=ncnn.Mat(keep).clone()
    ex=net.create_extractor(); ex.input('data',m); r,out=ex.extract('output'); assert r==0
    v=np.array(out,copy=True); v=v.reshape(3,a.shape[0]*4,a.shape[1]*4).transpose(1,2,0)
    assert np.isfinite(v).all() and v.max()<3, v.max()
    return v
def x4(a,T=200,P=16):
    h,w,_=a.shape; o=np.zeros((h*4,w*4,3),np.float32); b=np.pad(a,((P,P),(P,P),(0,0)),'reflect')
    for y in range(0,h,T):
        for x in range(0,w,T):
            hh=min(T,h-y); ww=min(T,w-x)
            r=run(b[y:y+hh+2*P,x:x+ww+2*P]); o[y*4:(y+hh)*4,x*4:(x+ww)*4]=r[P*4:(P+hh)*4,P*4:(P+ww)*4]
    return np.clip(o,0,1)
if __name__=='__main__':
    for f in sys.argv[2:]:
        t=time.time(); a=np.asarray(Image.open(f).convert('RGB'),np.float32)/255
        o=x4(a); Image.fromarray((o*255+.5).astype(np.uint8)).save(sys.argv[1]+'/'+os.path.basename(f)); print(f,o.shape,round(time.time()-t,1),flush=True)

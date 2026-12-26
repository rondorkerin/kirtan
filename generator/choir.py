from paths import OUT
from sing import *
from scipy.signal import fftconvolve,butter,sosfilt
from concurrent.futures import ProcessPoolExecutor
O=str(OUT)+'/'
S=starts();NR=len(ROUNDS);TAIL=3.0
def ln(r): return S[r+1]-S[r]+(TAIL if r<NR-1 else 0)
SIZE=[6,10,12,16,18,21,24,26,28,32,36,36,24]
def ir(sec,seed,pre=.018,hf=.45):
    r=np.random.default_rng(seed);n=int(sec*SR);t=np.arange(n)/SR;o=[]
    for c in range(2):
        x=r.standard_normal(n);lo=sosfilt(butter(2,1800,fs=SR,output='sos'),x);hi=x-lo
        y=lo*10**(-3*t/sec)+hi*10**(-3*t/(sec*hf))*.6;y*=np.minimum(1,t/.02)
        o.append(np.concatenate([np.zeros(int(pre*SR)),y]))
    o=np.array(o);return o/np.sqrt((o**2).sum(1,keepdims=True))
def lead(r):
    L=ln(r);rng=np.random.default_rng(100+r)
    y=sing(12,notes_for(r,0),S[r],L,62,rng,bright=1.0,vib=1.15)
    y+=.42*sing(12,notes_for(r,1),S[r],L,62,rng,bright=.8)
    return r,y
# (part, midi note of its D, throat size, level): sopranos and tenors carry the tune,
# altos sing under it, high tenors over it, basses hold the roots
PARTS=[('mel',62,.98,.95),('mel',50,.84,1.2),('bass',38,.74,1.7),('low',62,.92,1.0),('high',50,.88,.9),('mel',62,1.02,.85),
       ('bass',50,.78,1.2),('low',50,.80,1.1),('mel',50,.82,1.1),('low',62,.95,.95),('bass',38,.76,1.6),('high',62,1.06,.5)]
def choir(r):
    L=ln(r);n=int(L*SR);o=np.zeros((2,n))
    for i in range(SIZE[r]):
        rng=np.random.default_rng(1000+i*37+r);kind,root,w,lev=PARTS[i%12]
        if kind=='high' and root==62 and ROUNDS[r][0]=='C': root=50   # nobody shrieks
        spk=(i*7+3)%18
        off=.012+.03*rng.random();w*=rng.uniform(.97,1.03)
        nn=notes_for(r,1,off,kind)
        if r==11: nn=notes_for(r,0,off,kind)+nn   # everyone sings everything at the peak
        y=sing(spk,nn,S[r],L,root,rng,warp=round(w,3),vib=.5+.7*rng.random(),scoop=.3+.6*rng.random(),bright=.3)
        y*=rng.uniform(.8,1.1)*lev;p=(((i*5)%9)/8*2-1)*(.4 if kind=='bass' else .85);a=(p+1)*np.pi/4
        o[0]+=y*np.cos(a);o[1]+=y*np.sin(a)
    return r,o
def go(a): return a[0],{'lead':lead,'choir':choir}[a[0]](a[1])
if __name__=='__main__':
    import time;t=time.time()
    J=[('choir',r) for r in reversed(range(NR))]+[('lead',r) for r in range(NR)]
    H=ir(3.2,1);HL=ir(2.4,2)
    with ProcessPoolExecutor(4) as ex:
        for k,(r,y) in ex.map(go,J):
            n=y.shape[-1]
            if k=='lead':
                y=np.array([y,y]);w=np.array([fftconvolve(y[c],HL[c])[:n] for c in(0,1)]);y=.8*y+.30*w
            else:
                y=y/SIZE[r]**.62;w=np.array([fftconvolve(y[c],H[c])[:n] for c in(0,1)]);y=.7*y+.5*w
            np.save(O+f'{k}{r}.npy',y.astype(np.float32));print(k,r,round(float(np.sqrt((y**2).mean())),5),round(float(abs(y).max()),4),round(time.time()-t),flush=True)

from paths import OUT
import sys,numpy as np,warnings;warnings.filterwarnings('ignore')
import pyworld as pw
from song import *
from scipy.signal import resample_poly
SV=22050;FP=5.0;NM=['om','na','mah','shi','va','ya']
_c={}
def bank(spk,warp):
    if (spk,warp) in _c:return _c[spk,warp]
    z=np.load(str(OUT/f'spk{spk}.npz'));o={}
    for n in NM:
        L=np.log(z[n+'_sp']+1e-12);A=z[n+'_ap']
        if warp!=1:
            k=np.arange(L.shape[1]);q=np.minimum(k/warp,k[-1])
            L=np.array([np.interp(q,k,r) for r in L]);A=np.array([np.interp(q,k,r) for r in A])
        hz=lambda f:int(f/SV*2*(z[n+'_sp'].shape[1]-1))
        md=np.sqrt(z[n+'_sp'][:,hz(500):hz(3200)].mean(1))*(z[n+'_f']>0);md=np.convolve(md,np.ones(5)/5,'same')
        pk=int(np.argmax(md));v0=pk;v1=pk
        while v0>0 and md[v0-1]>.5*md[pk]:v0-=1
        while v1<len(md)-1 and md[v1+1]>.45*md[pk]:v1+=1
        o[n]=(L,A,z[n+'_f']>0,int(v0),int(v1))
    _c[spk,warp]=o;return o
def syl_frames(b,n,on,hold,rng):
    """indices into the source for `on` onset frames + `hold` sustained frames"""
    L,A,V,v0,v1=b[n];N=len(L)
    a=np.arange(v0-on,v0);a=np.clip(a,0,None)
    lo=v0+3;hi=max(lo+4,v1-3);coda=[]
    if n=='om':
        m0=min(N-6,v1+6);m1=max(m0+3,N-14)
        cl=int(hold*.38);tr=np.linspace(v1-3,m0,min(10,cl//2+1));rest=max(0,cl-len(tr))
        coda=np.concatenate([tr,m0+(m1-m0)*(.5-.5*np.cos(np.linspace(0,max(1,rest/60)*np.pi,rest)))])
    elif n=='mah':
        cl=min(int(hold*.2),12);coda=np.linspace(hi,min(N-3,v1+6),cl)
    h=hold-len(coda)
    w=np.cumsum(rng.uniform(.25,.7,max(h,1)))
    span=hi-lo;p=w%(2*span);mid=lo+np.where(p<span,p,2*span-p)
    return np.concatenate([a,mid[:h],coda])
def sing(spk,notes,t0,dur,root,rng,warp=1.,vib=1.,scoop=.6,bright=0.,breath=1.):
    """notes: (start,end,name,[(time,semi)...],gap_after). Returns 44.1k audio for [t0,t0+dur]"""
    b=bank(spk,warp);F=int(dur*200);nb=1025 if False else b['om'][0].shape[1]
    Ls=np.full((F,nb),-27.6);Ap=np.ones((F,nb));f0=np.zeros(F);amp=np.zeros(F);semi=np.full(F,np.nan);W=np.zeros(F)
    Ls[:]=0;Ap[:]=0
    vo=np.zeros(F)
    for (s,e,n,p,gap) in notes:
        on={'shi':24,'om':6,'ya':14,'va':14,'na':15,'mah':17}[n];on=min(on,b[n][3])
        i0=int(round((s-t0)*200));i1=int(round((e-t0)*200))
        if i0-on<0 or i1>F-2: continue
        ix=syl_frames(b,n,on,i1-i0+(0 if gap else 6),rng)
        L,A,V,v0,v1=b[n];j=np.clip(ix,0,len(L)-1.001);k=j.astype(int);fr=(j-k)[:,None]
        l=L[k]*(1-fr)+L[k+1]*fr;a=A[k]*(1-fr)+A[k+1]*fr
        # level each voiced frame, keep consonant dips
        en=np.log(np.exp(l).mean(1)+1e-12);ref=np.median(en[on:]);d=en-ref
        l=l-ref;l[on:]-=np.where(np.abs(d[on:])<1.6,d[on:]*.7,0)[:,None]
        fr=np.arange(i0-on,i0-on+len(ix));w=np.ones(len(ix));r=5
        w[:r]=np.linspace(.1,1,r);w[-r:]=np.minimum(w[-r:],np.linspace(1,.1,r))
        Ls[fr]+=l*w[:,None];Ap[fr]+=a*w[:,None];W[fr]+=w;vo[fr]+=w*V[k]
        g=np.ones(len(ix));at=8 if n=='om' else 3;g[:at]*=np.linspace(.0 if n=='om' else .5,1,at)
        hl=len(ix)-on;g[on:]*=1-.18*np.linspace(0,1,hl)+.10*np.sin(np.pi*np.linspace(0,1,hl))
        if gap: rl=min(26,hl//3);g[-rl:]*=np.cos(np.linspace(0,np.pi/2,rl))**1.3
        if n=='na': g*=.9
        g[:on]*={'shi':2.3,'mah':1.7,'na':1.7,'va':1.5,'ya':1.2,'om':1}[n]
        amp[fr]=np.maximum(amp[fr],g)
        for q,(tt,sv) in enumerate(p):
            x=int(round((tt-t0)*200))-(on if q==0 else 0);semi[max(x,0):i1+8]=sv
    ok=W>0;Ls[ok]/=W[ok,None];Ap[ok]/=W[ok,None];vo[ok]/=W[ok];Ls[~ok]=-20;Ap[~ok]=1
    idx=np.arange(F);good=~np.isnan(semi)
    if not good.any():return np.zeros(int(dur*SR))
    s=np.interp(idx,idx[good],semi[good])
    held=np.zeros(F);c=0
    for i in range(1,F):
        c=c+1 if s[i]==s[i-1] else 0;held[i]=min(1,max(0,(c-45)/90))
    k=np.hanning(21);k/=k.sum();s=np.convolve(np.pad(s,10,'edge'),k,'valid')
    for (a0,_,n,p,g) in notes:   # little scoop into notes
        i=int((a0-t0)*200)
        if 0<=i<F-40 and n in('om','shi'): s[i-6 if i>6 else 0:i+24]-=scoop*np.linspace(1,0,len(s[i-6 if i>6 else 0:i+24]))**2
    rate=5.1+.35*rng.standard_normal();ph=np.cumsum(rate+.35*np.sin(idx/170+rng.random()*6))/200*2*np.pi+rng.random()*6
    g=np.arange(0,F+100,100);dr=np.interp(idx,g,rng.standard_normal(len(g))*.09);jit=np.convolve(rng.standard_normal(F),np.ones(5)/5,'same')*.05
    s=s+vib*.30*held*np.sin(ph)+dr+jit
    f0=np.where((vo>.4)&ok,440*2**((root+s-69)/12),0)
    fz=np.linspace(0,SV/2,nb)
    tilt=bright*np.exp(-((fz-2900)/900)**2)  # singer's formant
    shim=1+.05*held*np.sin(ph+1)
    sp=np.exp(Ls+tilt)*((amp*shim)**2)[:,None]*1e-4+1e-14
    y=pw.synthesize(f0,sp.astype(float).copy(order='C'),np.clip(Ap*breath,1e-4,1).copy(order='C'),SV,FP)
    y=resample_poly(y,2,1);n=int(dur*SR);y=np.pad(y,(0,max(0,n-len(y))))[:n]
    return y
def notes_for(r,which,off=0.,kind='mel'):
    mel=ROUNDS[r][0];o=[]
    for k,ph in enumerate(MEL[mel]):
        for i,((b,l,p),n) in enumerate(zip(ph,NM)):
            B0=r*RB+16*which+8*k+b
            if r==len(ROUNDS)-1 and which==1 and k==1 and i==5: l=4.
            o.append((float(T(B0))+off,float(T(B0+l*(.97 if i==5 else 1)))+off,n,[(float(T(B0+f*l))+off,part(kind,mel,k,b+f*l,s)) for f,s in p],i==5))
    return o

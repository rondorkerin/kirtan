import numpy as np
from song import *
from scipy.signal import fftconvolve,butter,sosfilt,lfilter
from choir import S,ln,NR,ir,O
R=np.random.default_rng(5);D2=440*2**((38-69)/12)
N=int((END+4)*SR)
def add(o,t,y,g=1,p=0):
    i=int(t*SR)
    if i<0 or i>=N:return
    a=(p+1)*np.pi/4;y=y[:N-i];o[0,i:i+len(y)]+=y*g*np.cos(a)*1.2;o[1,i:i+len(y)]+=y*g*np.sin(a)*1.2
def pluck(f,sec=5.5):
    t=np.arange(int(sec*SR))/SR;y=np.zeros(len(t))
    for k in range(1,int(min(40,7000/f))):
        c=.35+.035*k   # jawari: upper partials bloom one after another
        e=np.exp(-t*(.55+.045*k))*(.35+np.exp(-((t-c)/(.35+.01*k))**2)*1.4)
        y+=np.sin(2*np.pi*f*k*(1+.00004*k*k)*t+R.random()*6)*e*k**-.75
    return y*np.minimum(1,t/.004)*np.minimum(1,(sec-t)/.5)*.12
def reed(f,d,a=.05,rel=.12,br=1.):
    n=int((d+rel)*SR);t=np.arange(n)/SR;y=np.zeros(n)
    for det,g in((1.0018,1),(.9985,.9),(2.001,.35)):
        for k in range(1,int(min(18,6500/(f*det)))+1): y+=g*np.sin(2*np.pi*f*det*k*t+R.random()*6)*[1,.75,.6,.5,.32,.3,.2,.16,.12,.1,.08,.07,.05,.05,.04,.04,.03,.03][k-1]*(br if k>4 else 1)
    e=np.minimum(1,t/a)*np.minimum(1,np.maximum(0,(d+rel-t)/rel));return y*e*(1+.05*np.sin(2*np.pi*5*t))*.06
def bass(d=.5,f=62,glide=26,v=1):
    t=np.arange(int(d*SR))/SR;ph=2*np.pi*np.cumsum(f+glide*np.exp(-t*16)+10*np.sin(np.pi*np.minimum(1,t/.35))*(d>.4))/SR
    return (np.sin(ph)+.3*np.sin(2*ph))*np.exp(-t*(5.5 if d>.4 else 12))*np.minimum(1,t/.002)*v
def nadd(f,modes,dec,v=1,nz=.3):
    t=np.arange(int(.45*SR))/SR;y=sum(a*np.sin(2*np.pi*f*m*t)*np.exp(-t*dec*(1+.35*i)) for i,(m,a) in enumerate(modes))
    return (y+nz*R.standard_normal(len(t))*np.exp(-t*220))*np.minimum(1,t/.0008)*v
DN=[nadd(294,[(1,1),(2.0,.7),(3.01,.5),(4.02,.3)],9) for _ in range(3)]
TE=[nadd(330,[(1,.5),(1.6,.5),(2.4,.4)],55,nz=.8) for _ in range(3)]
hp=butter(2,2500,'high',fs=SR,output='sos')
def kart(d=.10):
    t=np.arange(int(d*4*SR))/SR;y=sum(np.sin(2*np.pi*f*t+R.random()*6) for f in(3150,4210,5370,6890,8120,9700));return sosfilt(hp,y+R.standard_normal(len(t))*1.2)*np.exp(-t/d*1.6)*.13
KO=[kart(.13) for _ in range(3)];KC=[kart(.028) for _ in range(4)]
def clap():
    t=np.arange(int(.25*SR))/SR;y=np.zeros(len(t))
    for _ in range(9):
        i=int(R.random()*.022*SR);n=R.standard_normal(len(t)-i)*np.exp(-t[:len(t)-i]*R.uniform(45,85));y[i:]+=n
    return sosfilt(butter(2,[900,3600],'band',fs=SR,output='sos'),y)*.35
CL=[clap() for _ in range(5)]
dry=np.zeros((2,N));dr=np.zeros((2,N))
# tanpura throughout
pl=[pluck(D2*1.5),pluck(D2*2),pluck(D2*2.003),pluck(D2)];t=.1;i=0
while t<END-3:
    add(dry,t,pl[i%4],.95 if t<S[4] else .7,[-.5,-.2,.3,.1][i%4]);t+=[1.05,.95,.95,1.35][i%4];i+=1
HL_=[0,.45,.6,.7,.8,.85,.9,.95,1,1,1.05,1.1,.6]
for r,(mel,_bpm) in enumerate(ROUNDS):
    for ph in range(4):
        b0=r*RB+8*ph;call=ph<2;last=r==NR-1
        for (b,l,root,q) in CH[mel][ph%2]:
            if not HL_[r]:continue
            t0=T(b0+b);d=T(b0+b+l)-t0
            if last and ph==3 and b==6:d=5
            for s in (root-12,root,root+(4 if q=='M' else 3),root+7):
                s=s if s<=9 else s-12
                add(dry,t0,reed(D2*2*2**(s/12),d,.09,.2,.6),HL_[r]*.5,-.25)
            if r>=3 and not last: # soft bass pulse
                for k in range(int(np.ceil(l/ (2 if r<7 else 1)))):
                    tt=T(b0+b+k*(2 if r<7 else 1));x=np.arange(int(.55*SR))/SR;fb=D2*2**(((root+5)%12-5)/12)
                    add(dry,tt,(np.sin(2*np.pi*fb*x)+.45*np.sin(4*np.pi*fb*x)+.15*np.sin(6*np.pi*fb*x))*np.exp(-x*4)*np.minimum(1,x/.008)*.32,.6+.04*r)
        if r>=1:  # harmonium follows the tune
            for (b,l,p) in MEL[mel][ph%2]:
                for q,(f,s) in enumerate(p):
                    e=p[q+1][0] if q+1<len(p) else 1;t0=T(b0+b+f*l);add(dry,t0,reed(D2*4*2**(s/12),T(b0+b+e*l)-t0,.03,.1),(.5 if call else .75)*HL_[r],.15)
    if r==12: continue
    v=[0,0,.45,.6,.7,.78,.85,.9,.95,1,1,1.05][r]
    for bar in range(8):
        b0=r*RB+4*bar;fill=bar%4==3 and r>=5
        if v:
            pat=[(0,'D',1),(1,'n',.7),(1.5,'t',.5),(2,'n',.6),(2.5,'k',.45),(3,'D',.8),(3.5,'n',.7)]
            if r>=5: pat+=[(.5,'g',.6),(1.75,'t',.3),(2.75,'g',.5)]
            if r>=8: pat+=[(.25,'t',.3),(.75,'t',.35),(3.25,'t',.35),(3.75,'g',.5)]
            if fill: pat+=[(3+k/4,'n' if k%2 else 'D',.7) for k in range(4)]
            for b,k,a in pat:
                tt=T(b0+b)+R.normal(0,.003);a*=v*R.uniform(.85,1.1)
                if k in'Dg':add(dr,tt,bass(.55 if k=='D' else .3),a*.62,-.1)
                if k in'Dn':add(dr,tt,DN[R.integers(3)],a*.26,.2)
                if k in'tk':add(dr,tt,TE[R.integers(3)],a*.35,.25)
        if r>=4: # kartals: ting ting taa
            g=.35+.07*(r-4)
            for b in range(4):
                add(dr,T(b0+b)+R.normal(0,.003),(KC if b%4 in(0,1) else KO)[R.integers(3)],g,.45)
                if r>=7:add(dr,T(b0+b+.5)+R.normal(0,.003),KC[R.integers(4)],g*.6,-.45)
                if r>=10:
                    for q in(.25,.75):add(dr,T(b0+b+q),KC[R.integers(4)],g*.35,-.3)
        if r>=6:
            for b in(1,3):
                for k in range(1+(r>=8)+(r>=10)):add(dr,T(b0+b)+R.uniform(0,.018),CL[R.integers(5)],.35+.05*(r-6),R.uniform(-.8,.8))
# a cymbal wash into each new section
for r in(3,6,8,11,12):
    x=np.arange(int(2.6*SR))/SR;y=sosfilt(hp,R.standard_normal(len(x)))*np.where(x<1.8,(x/1.8)**3,np.exp(-(x-1.8)*4))*.06;add(dr,T(r*RB)-1.8,y,1,0)
H=ir(2.6,7);tot=dry+dr;w=np.array([fftconvolve(dry[c]*.35+dr[c]*.16,H[c])[:N] for c in(0,1)]);tot=tot+w
for r in range(NR):
    a=int(S[r]*SR);n=int(ln(r)*SR);np.save(O+f'band{r}.npy',tot[:,a:a+n].astype(np.float32));print('band',r,round(float(np.sqrt((tot[:,a:a+n]**2).mean())),4),round(float(abs(tot[:,a:a+n]).max()),3))

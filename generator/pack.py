from paths import APP
import numpy as np,json,subprocess
from concurrent.futures import ThreadPoolExecutor
from song import *
from choir import S,ln,NR,O,SIZE
from sing import notes_for
A=str(APP)+'/'
def act(y): m=np.sqrt((y**2).mean(0));e=np.convolve(m[::50],np.ones(400)/400,'same');k=e>.25*e.max();return np.sqrt((y[:,::50][:,k]**2).mean())
def enc(j):
    k,r=j;y=np.load(O+f'{k}{r}.npy');u=min(r,11)/11
    if r==12:u=.35
    if k=='lead':y=y*(.085+.02*u)/act(y)
    if k=='choir':y=y*(.095+.055*u)/act(y)
    if k=='band':
        y=y*(.34+.10*u)
        n=int(.05*SR)
        if r>0:y[:,:n]*=np.linspace(0,1,n)
        if r<NR-1:c=int((S[r+1]-S[r])*SR);y[:,c:c+n]*=np.linspace(1,0,n);y[:,c+n:]=0;y=y[:,:c+n+100]
        else:n=int(5*SR);y[:,-n:]*=np.linspace(1,0,n)
    y=np.where(abs(y)>.7,np.sign(y)*(.7+.28*np.tanh((abs(y)-.7)/.28)),y)
    if k=='lead':y=y[:1]*.5+y[1:]*.5
    c=y.shape[0]
    subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(SR),'-ac',str(c),'-i','-','-b:a',{'lead':'80k','choir':'112k','band':'128k'}[k],A+f'audio/{k}{r}.mp3'],input=y.T.astype('<f4').tobytes(),check=True)
    return k,r,round(float(act(y)),3),round(float(abs(y).max()),2)
with ThreadPoolExecutor(4) as ex: print(*sorted(ex.map(enc,[(k,r) for k in('lead','choir','band') for r in range(NR)])),sep='\n')
rounds=[]
for r,(m,b) in enumerate(ROUNDS):
    P=[]
    for w in(0,1):
        ns=notes_for(r,w);lo=notes_for(r,w,0.,'low');hi=notes_for(r,w,0.,'high')
        for p in(0,1):
            P.append([[round(s,3),round(e,3),[[round(t,3),x,lo[p*6+i][3][j][1]-x,hi[p*6+i][3][j][1]-x] for j,(t,x) in enumerate(q)]] for i,(s,e,n,q,g) in enumerate(ns[p*6:p*6+6])])
    rounds.append(dict(at=round(float(S[r]),4),bpm=b,size=SIZE[r],begin=round(float(T(r*RB)),3),turn=round(float(T(r*RB+16)),3),end=round(float(T(r*RB+32)),3),phrases=P))
json.dump(dict(end=round(float(END),2),rounds=rounds),open(A+'song.json','w'),separators=(',',':'))

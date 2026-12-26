import numpy as np
SR=44100
B=[(0,1.5),(1.5,.5),(2,1),(3,1),(4,2),(6,1.55)]
def P(*n): return [(b,l,p) for (b,l),p in zip(B,n)]
MEL={'A':[P([(0,0)],[(0,0)],[(0,2)],[(0,4)],[(0,4),(.55,2)],[(0,0)]),P([(0,4)],[(0,4)],[(0,7)],[(0,4)],[(0,2),(.5,4),(.75,2)],[(0,0)])],
'B':[P([(0,7)],[(0,7)],[(0,9)],[(0,7)],[(0,4),(.6,7)],[(0,7)]),P([(0,7)],[(0,7)],[(0,9)],[(0,7)],[(0,4),(.5,2)],[(0,0)])],
'C':[P([(0,12)],[(0,12)],[(0,12)],[(0,9)],[(0,7),(.5,9)],[(0,12)]),P([(0,12)],[(0,9)],[(0,7)],[(0,9)],[(0,7),(.5,4),(.75,2)],[(0,0)])]}
# (beat,len,root,quality) per 8-beat phrase, semitones from D
CH={'A':[[(0,4,0,'M'),(4,2,9,'m'),(6,2,0,'M')],[(0,4,0,'M'),(4,2,7,'M'),(6,2,0,'M')]],
'B':[[(0,2,0,'M'),(2,1,5,'M'),(3,1,0,'M'),(4,2,9,'m'),(6,2,0,'M')],[(0,2,0,'M'),(2,1,5,'M'),(3,1,0,'M'),(4,2,7,'M'),(6,2,0,'M')]],
'C':[[(0,3,0,'M'),(3,3,5,'M'),(6,2,0,'M')],[(0,1.5,0,'M'),(1.5,2.5,5,'M'),(4,2,7,'M'),(6,2,0,'M')]]}
ROUNDS=[('A',60),('A',62),('A',65),('B',69),('B',73),('A',78),('B',83),('B',88),('C',94),('C',100),('C',106),('B',110),('A',58)]
RB=32
def chord(mel,phrase,beat):
    c=[x for x in CH[mel][phrase] if x[0]<=beat+1e-6][-1]
    return c[2],[(c[2]+k)%12 for k in (0,4 if c[3]=='M' else 3,7)]
def part(kind,mel,phrase,beat,s):
    """Pitch (semitones above the singer's own D) for one voice part under melody note s."""
    root,tones=chord(mel,phrase,beat)
    if kind=='mel': return s
    if kind=='low': return max(x for x in range(s-12,s-2) if x%12 in tones)   # next chord tone below
    if kind=='high': return min(x for x in range(s+3,s+13) if x%12 in tones)  # next chord tone above
    if kind=='bass': return root if root<=5 else root-12                      # the chord's root, down low
# tempo glides from each round's bpm to the next; last round settles
def curve():
    n=len(ROUNDS)*RB; k=16; b=np.arange(n*k+1)/k
    x=[];y=[]
    for i,(m,t) in enumerate(ROUNDS):
        nx=ROUNDS[i+1][1] if i+1<len(ROUNDS)-1 else t
        x+=[i*RB,i*RB+RB-1e-3];y+=[t,nx if i<len(ROUNDS)-2 else t]
    x[-1]=n;y[-1]=50
    bpm=np.interp(b,x,y); dt=60/bpm/k
    return b,np.concatenate([[0],np.cumsum((dt[1:]+dt[:-1])/2)])
_b,_t=curve()
INTRO=6.0
def T(b): return INTRO+np.interp(b,_b,_t)
END=T(len(ROUNDS)*RB)+5
def starts(): return [0.0]+[float(T(i*RB))-.5 for i in range(1,len(ROUNDS))]+[END]

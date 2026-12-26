from paths import MODEL,OUT
import sys,numpy as np,pyworld as pw,librosa,soundfile as sf
from piper import PiperVoice,SynthesisConfig
from scipy.signal import resample_poly
SY=['ओम','ना','मः','शि','वा','या']; NM=['om','na','mah','shi','va','ya']; SR=22050; FP=5.0
def main():
    v=PiperVoice.load(str(MODEL))
    for spk in range(18):
        out={}
        for w,n in zip(SY,NM):
            a=np.concatenate([c.audio_float_array for c in v.synthesize(w,SynthesisConfig(speaker_id=spk,length_scale=1.8 if n!='na' else 1.4,noise_scale=.4))]).astype(float)
            a,_=librosa.effects.trim(a,top_db=30,frame_length=512,hop_length=128)
            a=a/abs(a).max()*.7;a=np.pad(a,(220,220))
            f,t=pw.harvest(a,SR,f0_floor=65,f0_ceil=450,frame_period=FP);f=pw.stonemask(a,f,t,SR)
            sp=pw.cheaptrick(a,f,t,SR);ap=pw.d4c(a,f,t,SR)
            e=np.sqrt(sp.mean(1));e=np.convolve(e,np.ones(5)/5,'same')
            vo=f>0; good=np.where((e>.55*e.max())&vo)[0]
            out[n+'_f']=f;out[n+'_sp']=sp;out[n+'_ap']=ap;out[n+'_v']=np.array([good[0],good[-1]]) if len(good) else np.array([0,len(f)-1])
        np.savez(str(OUT/f'spk{spk}.npz'),**out)
        F=np.concatenate([out[n+'_f'] for n in NM]);F=F[F>0]
        print(spk,'f0',round(np.median(F)),'frames/vowel',[(len(out[n+'_f']),*out[n+'_v']) for n in NM],flush=True)
main()

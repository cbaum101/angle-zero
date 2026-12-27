"""Build the unsuppressed M4A4 sample bank from the supplied burst and reload."""
import sys,subprocess,json,base64
import numpy as np
from scipy.signal import butter,sosfilt
a=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',sys.argv[1],'-ar','44100','-ac','1','-f','f32le','-']),'<f4')
def clip(start,end,level,fade):
 x=sosfilt(butter(2,55,btype='highpass',fs=44100,output='sos'),a[round(start*44100):round(end*44100)])
 t=np.arange(len(x))/44100
 x*=np.minimum(1,t/.0007)*np.minimum(1,(t[-1]-t)/fade)**2
 if end<3.5:
  x*=np.exp(-t*9)
  x=np.pad(x,(0,round(.095*44100)))
  for delay,gain in [(1800,.14),(2820,-.082),(4100,.042)]:x[delay:]+=gain*x[:-delay].copy()
 x*=min(.84/max(abs(x)),level/np.std(x))
 print(start,len(x),np.std(x),max(abs(x)))
 return base64.b64encode(np.rint(x*32767).astype('<i2')).decode()
bank={'rif_m4a1':[clip(s,s+.085,.146,.016)for s in [.426,.518,.609]],'m4reload':[clip(3.62,5.67,.085,.08)]}
open('assets/m4audio18.ts','w').write('export const m4audio='+json.dumps(bank)+'\n')

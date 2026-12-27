import json,base64,subprocess,sys
bank={}
def cut(path,key,start,end):
 data=subprocess.check_output(['ffmpeg','-v','error','-i',path,'-af',f'atrim=start={start}:end={end},asetpts=PTS-STARTPTS,highpass=f=100,lowpass=f=9200,afade=t=in:d=0.008,areverse,afade=t=in:d=0.04,areverse','-ar','44100','-ac','1','-f','s16le','-'])
 print(key,len(data)//2)
 bank[key]=[base64.b64encode(data).decode()]
cut(sys.argv[1],'plant',0,1.65)
cut(sys.argv[1],'defuse',2.04,3.76)
if len(sys.argv)>2:
 for name,start,end in zip(['rogue','nova','plant','defuse'],[0,1.77,3.45,5.21],[1.30,3.21,4.93,6.83]):cut(sys.argv[2],'anime'+name,start,end)
open('assets/calls18.ts','w').write('export const calls='+json.dumps(bank)+'\n')

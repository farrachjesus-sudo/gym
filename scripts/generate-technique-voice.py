"""Narración en español para los videos de técnica. Modelo Kokoro v1.0 (licencia Apache 2.0, permite uso comercial).
Instalar aparte: onnxruntime soundfile phonemizer-fork espeakng-loader, y en /tmp/tts/k el paquete kokoro-multi-lang-v1_0 de las
descargas (tts-models) de k2-fsa/sherpa-onnx en GitHub. Textos: scripts/technique-voice-lines.json.
Uso: python scripts/generate-technique-voice.py <guardia|jab|goblet> <29 voz de hombre | 28 voz de mujer> <etiqueta> [velocidad]
"""
import numpy as np, soundfile as sf, json, sys, glob, re, onnxruntime as ort, espeakng_loader
from phonemizer.backend.espeak.wrapper import EspeakWrapper
from phonemizer.backend import EspeakBackend
EspeakWrapper.set_library(espeakng_loader.get_library_path()); EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
d=glob.glob('/tmp/tts/k/*/model.onnx')[0][:-10]
tok={}
for l in open(d+'tokens.txt',encoding='utf8'):
    l=l.rstrip('\n'); a,b=l.rsplit(' ',1); tok[a if a else ' ']=int(b)
V=np.fromfile(d+'voices.bin',dtype=np.float32).reshape(-1,510,1,256)
o=ort.SessionOptions(); o.intra_op_num_threads=2; S=ort.InferenceSession(d+'model.onnx',o,providers=['CPUExecutionProvider'])
B=EspeakBackend('es-419',preserve_punctuation=True,with_stress=True,tie='^')
def ph(x):
    p=B.phonemize([x],strip=True)[0]
    for a,b in {'t^ʃ':'ʧ','d^ʒ':'ʤ','t^s':'ʦ','d^z':'ʣ','a^ɪ':'I','e^ɪ':'A','o^ʊ':'O','a^ʊ':'W','^':''}.items(): p=p.replace(a,b)
    return p
L=json.load(open('scripts/technique-voice-lines.json', encoding='utf8')); name,sid,tag=sys.argv[1],int(sys.argv[2]),sys.argv[3]; spd=float(sys.argv[4]) if len(sys.argv)>4 else 1.1
if name=='?': print(len(V),[i.name for i in S.get_inputs()]); sys.exit()
out=[]
for i,x in enumerate(L[name]):
    p=ph(x); miss={c for c in p if c not in tok}; t=[tok[c] for c in p if c in tok]
    if miss: print('faltan',miss,p)
    a=S.run(None,{'tokens':np.array([[0,*t,0]],dtype=np.int64),'style':V[sid][len(t)],'speed':np.array([spd],dtype=np.float32)})[0].squeeze()
    nz=np.where(abs(a)>.003)[0]; a=a[max(0,nz[0]-2400):nz[-1]+2400]
    sf.write(f'/tmp/tts/{name}-{tag}-{i}.wav',a,24000); out.append(round(len(a)/24000,2))
json.dump(out,open(f'/tmp/tts/{name}-{tag}.json','w')); print(name,tag,out)

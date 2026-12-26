import json,urllib.request,zipfile,os,glob
import ctranslate2, sentencepiece as spm
I=json.load(urllib.request.urlopen('https://raw.githubusercontent.com/argosopentech/argospm-index/main/index.json'))
M={}
for a,b in (('nl','en'),('en','fr')):
    x=[p for p in I if p['from_code']==a and p['to_code']==b][-1]; u=x['links'][0]; print('U|',x['package_version'],u)
    f=f'{a}_{b}.zip'; urllib.request.urlretrieve(u,f); zipfile.ZipFile(f).extractall(f'm_{a}'); d=glob.glob(f'm_{a}/*')[0]; print('U|',os.listdir(d))
    M[a]=(ctranslate2.Translator(d+'/model'),spm.SentencePieceProcessor(glob.glob(d+'/*.model')[0]) if glob.glob(d+'/*.model') else None)
def tr(a,L):
    t,s=M[a]; r=t.translate_batch([s.encode(x,out_type=str) for x in L],beam_size=4)
    return [''.join(y.hypotheses[0]).replace('▁',' ').strip() for y in r]
L=open('noms.txt',encoding='utf8').read().split('\n')
for a,b,c in zip(L,tr('nl',L),tr('en',tr('nl',L))): print('T|'+a+'|'+c+'|'+b)

import sys
from transformers import MarianMTModel, MarianTokenizer
n='Helsinki-NLP/opus-mt-nl-fr';t=MarianTokenizer.from_pretrained(n);m=MarianMTModel.from_pretrained(n)
L=open('noms.txt',encoding='utf8').read().split('\n')
for i in range(0,len(L),32):
    for a,b in zip(L[i:i+32],t.batch_decode(m.generate(**t(L[i:i+32],return_tensors='pt',padding=True),max_new_tokens=60),skip_special_tokens=True)): print('T|'+a+'|'+b)

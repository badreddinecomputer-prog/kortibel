import argostranslate.package as P, argostranslate.translate as T
P.update_package_index()
for a,b in (('nl','en'),('en','fr')):
    p=next(x for x in P.get_available_packages() if x.from_code==a and x.to_code==b); P.install_from_path(p.download())
for n in open('noms.txt',encoding='utf8').read().split('\n'): print('T|'+n+'|'+T.translate(n,'nl','fr'))

import json,os,shutil,subprocess,sys,threading,http.server,functools,tempfile,re
from datetime import date,timedelta
from playwright.sync_api import sync_playwright
SRC=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','public');W=tempfile.mkdtemp();D=W+'/site';shutil.copytree(SRC,D)
PAGE=open(D+'/index.html').read()
def lancement(oui): open(D+'/index.html','w').write(PAGE if oui else PAGE.replace('data-lancement="1"','data-lancement=""'))
lancement(False)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
    def end_headers(s): s.send_header('ETag',str(os.stat(D+'/promos.json').st_mtime_ns));super().end_headers()
    def send_head(s): del s.headers['If-Modified-Since'];return super().send_head()
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=D));threading.Thread(target=s.serve_forever,daemon=True).start();U=f'http://127.0.0.1:{s.server_port}/'
ok=ko=0
def v(nom,c,info=''):
    global ok,ko
    if c: ok+=1
    else: ko+=1
    print('OK ' if c else 'KO ',nom,'' if c else info)
def maj(jour,neuf):
    json.dump(neuf,open(W+'/n.json','w'));r=subprocess.run(['python3','-I',os.path.join(os.path.dirname(os.path.abspath(__file__)),'maj.py'),D+'/promos.json',W+'/n.json',jour,W+'/out.json',D+'/img/catalogue.json'],capture_output=True,text=True)
    if r.returncode==0: shutil.copy(W+'/out.json',D+'/promos.json')
    return r
lire=lambda:json.load(open(D+'/promos.json'))
B26=lire()
def ids(g): return g.evaluate("[...document.querySelectorAll('#promos-l [data-add]')].map(b=>b.dataset.add)")
def photos(g):
    n=g.locator('#promos-l img').count()
    return g.evaluate("""async()=>{const l=[...document.querySelectorAll('#promos-l img,#rue img,#trio img')];l.forEach(i=>i.loading='eager');await Promise.all(l.map(i=>i.complete?0:new Promise(r=>{i.onload=i.onerror=r})));return l.filter(i=>!i.naturalWidth).map(i=>i.src)}""")
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=["--no-sandbox"])
    c=b.new_context(viewport={"width":390,"height":844},locale="fr-BE",timezone_id="Europe/Brussels");g=c.new_page();er=[];g.on("pageerror",lambda e:er.append(str(e)));g.on("response",lambda r:r.status>=400 and 'favicon' not in r.url and er.append(r.url))
    def jour(d,h="09:00:00"): g.clock.set_fixed_time(f"{d}T{h}+01:00");g.goto(U);g.wait_for_function("document.querySelector('#compte').textContent");g.wait_for_timeout(150)
    # --- 26/12 : visite, essai, liste, panier, alertes
    jour('2026-12-26');v('sans essai : 8 promos',len(ids(g))==8);v('message « autres promos »',str(len(B26)-8) in g.inner_text('#verrou'),g.inner_text('#verrou'))
    g.evaluate("location.hash='tarif'");g.wait_for_timeout(150);g.click("[data-essai='1']");g.wait_for_timeout(250)
    v('essai : toutes les promos',len(ids(g))==len(B26));v('toutes les photos se chargent',photos(g)==[],photos(g)[:3])
    v('photo fidèle, sinon nom écrit',g.locator('#promos-l img').count()==sum('photo' in x for x in B26) and g.locator('#promos-l .nue').count()==sum('photo' not in x for x in B26))
    v('remise affichée = remise calculée',g.evaluate("""P=>[...document.querySelectorAll('#promos-l article')].every(a=>{const p=P.find(p=>p.id===a.querySelector('[data-add]').dataset.add);return a.querySelector('.pct').textContent==='-'+Math.round((1-p.prix/p.normal)*100)+'%'})""",B26))
    demain=[x for x in B26 if x['fin']=='2026-12-27'];long=[x for x in B26 if x['fin']>='2027-01-24'];v('données : des promos finissent le 27/12',len(demain)>5)
    X,Y=demain[0],long[0]
    for q in(X,Y): g.click(f"#promos-l [data-add='{q['id']}']")
    v('liste : compteur (2)','(2)' in g.inner_text('#menu'))
    def tri(k): g.select_option('#tri',k);g.wait_for_timeout(80);return ids(g)
    M={x['id']:x for x in B26}
    l=tri('fin');v('tri par date de fin',all(M[a]['fin']<=M[z]['fin'] or M[a].get('sansfin') or M[z].get('sansfin') for a,z in zip(l,l[1:])))
    l=tri('prix');v('tri par prix',all(M[a]['prix']<=M[z]['prix'] for a,z in zip(l,l[1:])));tri('top')
    import re as _re
    def genre(x):
        m=_re.search(r'(\d+)\+(\d+) grat',x['mecanique']);r=int(m[2])/(int(m[1])+int(m[2])) if m else 0
        return 'm' if not m else 'x' if r>.51 else 'd' if r>.49 else 'u'
    kos=[]
    for k in 'xdum':
        g.click(f"#types [data-t2='{k}']");g.wait_for_timeout(60)
        if sorted(ids(g))!=sorted(x['id'] for x in B26 if genre(x)==k): kos.append(k)
    v('filtre par type de promo (1+2, 1+1, 2+1, -50 %)',not kos,kos);g.click("#types [data-t2='']")
    v('que des vraies promos',all(genre(x)!='m' or 1-x['prix']/x['normal']>=.495 for x in B26))
    v('badge « gratuit » sur chaque produit offert',g.locator('#promos-l .cadeau').count()==sum(genre(x)!='m' for x in B26))
    bad=[]
    for m in sorted({x['magasin'] for x in B26}):
        g.select_option('#mag',m);g.wait_for_timeout(20)
        if sorted(ids(g))!=sorted(x['id'] for x in B26 if x['magasin']==m): bad.append(m)
    v('filtre magasin : tous les magasins',not bad and len({x['magasin'] for x in B26})>=15,bad);g.select_option('#mag','')
    bad=[]
    for r in sorted({x['rayon'] for x in B26}):
        g.locator(f'#rue [data-r="{r}"]').click();g.wait_for_timeout(20)
        if sorted(ids(g))!=sorted(x['id'] for x in B26 if x['rayon']==r): bad.append(r)
    v('filtre rayon : tous',not bad,bad);g.locator('#rue [data-r=""]').click()
    for q,att in [('pepsi','pepsi'),('TÉLÉ','télé'),('koffie','café'),('zalm','saumon'),('stofzuiger','aspirateur'),('wasmiddel','lessive'),('chat','chat'),('hond','chien'),('viande','viande'),('kip','poulet'),('chips','chips'),('poisson','poisson')]:
        g.fill('#q',q);g.wait_for_timeout(230);t=g.locator('#promos-l h3').all_inner_texts();v(f'recherche « {q} »',len(t)>0,t)
    g.fill('#q','zzzz');g.wait_for_timeout(230);v('recherche sans résultat : message clair',len(g.inner_text('#verrou'))>10);g.fill('#q','');g.wait_for_timeout(230)
    # fiches : toutes les ouvrir et comparer avec les données
    mauvais=[]
    for q in B26:
        r=g.evaluate("id=>{document.querySelector(`#promos-l [data-fiche=\"${id}\"]`).click();const d=document.querySelector('#fiche'),o={o:d.open,t:d.innerText,n:d.querySelectorAll('section').length,s:[...d.querySelectorAll('section p')].every(p=>p.textContent.trim().length>5)};d.querySelector('[data-fermer]').click();return{...o,f:!d.open}}",q['id'])
        e=lambda x:f"{x:,.2f}".replace(',',' ').replace('.',',')
        tx=r['t'].replace('\u202f',' ').replace('\xa0',' ')
        if not(r['o'] and r['f'] and r['s'] and r['n']>=3 and q['produit'] in tx and q['magasin'] in tx and e(q['prix']) in tx and e(q['normal']) in tx and 'undefined' not in tx and 'NaN' not in tx): mauvais.append((q['produit'],r))
    v(f'fiches : les {len(B26)} s’ouvrent avec description, prix, explication et astuce',not mauvais,mauvais[:2])
    v('cartes : description visible partout',g.evaluate("[...document.querySelectorAll('#promos-l .desc')].every(p=>p.textContent.length>10)"))
    g.click(f"#promos-l [data-fiche='{long[1]['id']}']");g.click("#fiche [data-add]");v('fiche : ajout à la liste, bouton de la carte à jour',g.get_attribute(f"#promos-l [data-add='{long[1]['id']}']",'aria-pressed')=='true');g.click("#fiche [data-add]");g.keyboard.press('Escape');g.wait_for_timeout(80);v('fiche : Échap ferme et rend la place',g.evaluate("document.activeElement.dataset.fiche")==long[1]['id'])
    g.evaluate("location.hash='panier'");g.wait_for_timeout(150);g.fill('#envie','pizza');g.press('#envie','Enter');g.wait_for_timeout(100);v('panier : produit ajouté','pizza' in g.inner_text('#envies'))
    for n in '123': g.click(f"[data-arrets='{n}']");v(f'panier : {n} magasin(s) au plus',g.locator('#plan .etapes h2').count()<=int(n))
    g.evaluate("location.hash='alertes'");g.wait_for_timeout(150);mot=X['produit'].split()[0];g.fill('#mot',X['produit']);g.press('#mot','Enter');g.wait_for_timeout(100);v('alerte trouvée le 26',X['magasin'] in g.inner_text('#mots'),g.inner_text('#mots'))
    for lg,mo in [('nl','winkels'),('de','Geschäften'),('en','stores'),('fr','magasins')]: g.select_option('#langue',lg);g.wait_for_timeout(80);v(f'langue {lg}',mo in g.evaluate("document.querySelector('#resume').textContent") and g.evaluate("document.documentElement.lang")==lg)
    # --- 27/12 : relevé du matin
    vus=[x for x in B26 if x['fin']>='2026-12-27'][:60]
    neuf=[{k:w for k,w in x.items() if k not in('id','releve')} for x in vus]
    N=[dict(magasin='Lidl',produit='Télé Hisense 55 pouces',rayon='Électronique',mecanique='-50 %',prix=39.99,normal=79.98,debut='2026-12-27',fin='2026-12-30'),
       dict(magasin='Colruyt',produit="Chocolat Côte d'Or noir",rayon='Épicerie',mecanique='1+1 gratuit',prix=2.5,debut='2026-12-27',fin='2027-01-05'),
       dict(magasin='Fnac',produit='Imprimante inconnue',rayon='Électronique',mecanique='-30 %',prix=70,normal=100,sansfin=True),
       dict(magasin='Aldi',produit='Prix faux',rayon='Frais',mecanique='-50 %',prix=9,normal=10,debut='2026-12-27',fin='2026-12-30'),
       dict(magasin='Aldi',produit='Déjà finie',rayon='Frais',mecanique='-50 %',prix=1,normal=2,debut='2026-12-01',fin='2026-12-20')]
    r=maj('2026-12-27',neuf+N);print('   ',r.stdout.strip());A27=lire();I=lambda L:{x['id'] for x in L}
    v('27/12 mise à jour : aucune promo finie gardée',all(x['fin']>='2026-12-27' for x in A27))
    v('27/12 toutes les promos encore valables restent',{x['id'] for x in B26 if x['fin']>='2026-12-27'}<=I(A27),{x['id'] for x in B26 if x['fin']>='2026-12-27'}-I(A27))
    v('27/12 les 3 nouvelles sont ajoutées, les 2 fausses refusées',{x['produit'] for x in A27}-{x['produit'] for x in B26}=={n['produit'] for n in N[:3]})
    jour('2026-12-27');v('site 27/12 = données du jour',set(ids(g))==I(A27));v('badge « Nouveau » sur les 3 seulement',g.locator('.neuf').count()==3,g.locator('.neuf').count())
    f=lambda pr:g.evaluate("n=>[...document.querySelectorAll('#promos-l article')].find(a=>a.querySelector('h3').textContent===n)?.querySelector('img')?.src.split('/').pop()||'sans'",pr)
    v('photo automatique : télé et chocolat, et aucune photo pour un produit inconnu',[f(n['produit']) for n in N[:3]]==['tele.webp','chocolat.webp','sans'],[f(n['produit']) for n in N[:3]]);v('photos du 27 chargées',photos(g)==[])
    # --- nuit du 27 au 28, page restée ouverte, sans nouveau relevé
    v('le 27, la promo X est encore là',X['id'] in ids(g))
    g.clock.set_fixed_time("2026-12-28T00:01:00+01:00");g.evaluate("document.dispatchEvent(new Event('visibilitychange'))");g.wait_for_timeout(500)
    fin27=lambda d:{x['id'] for x in lire() if x['fin']>=d}
    v('minuit, page ouverte : les promos finies partent seules',set(ids(g))==fin27('2026-12-28') and X['id'] not in ids(g))
    # --- jours suivants sans relevé (panne)
    for d in ['2026-12-29','2026-12-30','2027-01-01','2027-01-04','2027-01-08']:
        jour(d);v(f'{d} sans relevé : seules les promos valables ({len(ids(g))})',set(ids(g))==fin27(d))
    jour('2026-12-28');g.evaluate("location.hash='liste'");g.wait_for_timeout(200);t=g.inner_text('#courses');v('liste : la promo finie est partie, l’autre reste',X['produit'] not in t and Y['produit'] in t,t)
    g.evaluate("location.hash='alertes'");g.wait_for_timeout(150);v('alerte : ne propose plus la promo finie','Pas de promo en ce moment' in g.inner_text('#mots'),g.inner_text('#mots'))
    v('sans date de fin : affichée 2 jours, puis retirée si non revue','imprimante' in ' '.join(fin27('2026-12-29')) and 'imprimante' not in ' '.join(fin27('2026-12-30')))
    # --- relevé vide ou en panne
    av=open(D+'/promos.json').read();r=maj('2026-12-28',[]);v('relevé vide : arrêt, rien n’est effacé',r.returncode!=0 and open(D+'/promos.json').read()==av)
    # --- retour d'une promo revue avec une nouvelle date
    Z=next(x for x in lire() if x['fin']=='2026-12-31');n=[{k:w for k,w in x.items() if k not in('id','releve')} for x in lire() if x['fin']>='2026-12-28' and x['id']!=Z['id']][:30]+[{**{k:w for k,w in Z.items() if k not in('id','releve')},'fin':'2027-01-10'}]
    r=maj('2026-12-28',n);print('   ',r.stdout.strip());zz=[x for x in lire() if x['id']==Z['id']];v('promo prolongée : une seule fiche, nouvelle date',len(zz)==1 and zz[0]['fin']=='2027-01-10')
    # --- 14 jours automatiques d'affilée
    cur=date(2026,12,28);souci=[]
    for k in range(14):
        cur+=timedelta(1);J=cur.isoformat();avant=lire()
        lus=[{k2:w for k2,w in x.items() if k2 not in('id','releve')} for x in avant if x['fin']>=J][:25]+[dict(magasin=f'Test{k%5}',produit=f'Fromage du jour {k}-{i}',rayon='Frais',mecanique='-40 %',prix=3,normal=5,debut=J,fin=(cur+timedelta(i%6)).isoformat()) for i in range(12)]
        r=maj(J,lus);ap=lire()
        if r.returncode or any(x['fin']<J for x in ap) or not {x['id'] for x in avant if x['fin']>=J}<=I(ap): souci.append((J,r.stdout))
        jour(J);
        if g.inner_text('#compte') and J<'2027-01-09' and set(ids(g))!=I(ap): souci.append((J,'site',len(ids(g)),len(ap)))
    v('14 jours automatiques d’affilée (jusqu’au 11/01/2027)',not souci,souci)
    jour('2027-01-08');g.evaluate("location.hash='tarif'");g.wait_for_timeout(100);v('essai : dernier jour','1' in g.inner_text('#o-t'),g.inner_text('#o-t'));jour('2027-01-09');v('essai fini : retour à 8 promos',len(ids(g))==8,len(ids(g)))
    # --- fichier illisible
    g.route('**/promos.json*',lambda r:r.abort());g.goto(U);g.wait_for_timeout(400);v('panne réseau : message, pas de page blanche',len(g.inner_text('#resume'))>10,g.inner_text('#resume'));g.unroute('**/promos.json*')
    # --- clavier
    shutil.copy(SRC+'/promos.json',D+'/promos.json');jour('2026-12-26');g.keyboard.press('Tab');v('clavier : lien « Aller aux promos » en premier',g.evaluate("document.activeElement.id")=='saut');g.keyboard.press('Enter');g.wait_for_timeout(100);v('clavier : le lien mène aux promos',g.evaluate("document.activeElement.id")=='compte')
    for _ in range(3): g.keyboard.press('Tab')
    g.keyboard.press('Enter');g.wait_for_timeout(100);v('clavier : ajouter une promo','(' in g.inner_text('#menu'))
    # --- mes magasins, plat du jour, liste cochée, liens directs, partage
    g.evaluate("localStorage.clear()");jour('2026-12-26');v('plat du jour sans essai : ingrédients sans prix',g.locator('#repas h3').count()==1 and '€' not in g.inner_text('#repas'))
    g.evaluate("location.hash='magasin=Colruyt'");g.wait_for_timeout(200);v('lien direct magasin sans essai : 3 promos',len(ids(g))==3 and all(M[i]['magasin']=='Colruyt' for i in ids(g)))
    g.evaluate("location.hash='tarif'");g.wait_for_timeout(150);g.click("[data-essai='1']");g.wait_for_timeout(250);jour('2026-12-26')
    noms=[]
    for _ in range(14):
        noms.append(g.inner_text('#repas h3'));z=g.evaluate("[...document.querySelectorAll('#repas [data-fiche]')].map(b=>b.dataset.fiche)");tot=sum(M[i]['prix'] for i in z)
        if f'{tot:.2f}'.replace('.',',') not in g.inner_text('#repas .q') or any(M[i]['debut']>'2026-12-26' for i in z): noms.append('FAUX '+noms[-1])
        g.click('[data-plat]')
    v('plat du jour : prix justes, plats variés',len(set(noms))>=8 and not any('FAUX' in n for n in noms),noms)
    g.click('#repas [data-tout]');g.wait_for_timeout(200);k=g.locator('[data-coche]').first;i=k.get_attribute('data-coche');k.check();eco=f"{M[i]['normal']-M[i]['prix']:.2f}".replace('.',',')
    v('liste cochée : économie comptée',eco in g.inner_text('#gagne'),g.inner_text('#gagne'));jour('2026-12-26');g.evaluate("location.hash='liste'");g.wait_for_timeout(150);v('économie gardée après rechargement',eco in g.inner_text('#gagne'))
    n=g.locator('[data-coche]').count();g.click('[data-vide]');v('enlever les produits cochés',g.locator('[data-coche]').count()==n-1 and eco in g.inner_text('#gagne'))
    g.evaluate("window.open=(u)=>{window.vu=u};navigator.share=undefined");g.evaluate(f"location.hash='promo={i}'");g.wait_for_timeout(200);v('lien partagé : ouvre la bonne fiche',M[i]['produit'] in g.inner_text('#f-n'))
    g.click('#fiche [data-part]');g.wait_for_timeout(100);u=g.evaluate("decodeURIComponent(window.vu||'')");v('partage WhatsApp : produit, prix et lien',u.startswith('https://wa.me/') and M[i]['produit'] in u and '#promo='+i in u,u)
    g.keyboard.press('Escape');g.evaluate("location.hash='promo=nexiste-pas'");g.wait_for_timeout(150);v('lien d’une promo finie : on le dit',g.locator('#fiche[open]').count()==1 and 'finie' in g.inner_text('#fiche'));g.keyboard.press('Escape')
    g.click('#mags-t');g.click("[data-g='Aldi']");g.click("[data-g='Lidl']");g.wait_for_timeout(100);v('mes magasins : tout le site suit',sorted(ids(g))==sorted(x['id'] for x in B26 if x['magasin'] in('Aldi','Lidl')))
    jour('2026-12-26');v('mes magasins : gardés après rechargement',len(ids(g))==sum(x['magasin'] in('Aldi','Lidl') for x in B26));g.evaluate("location.hash='liste'");g.wait_for_timeout(100);v('la liste garde les autres magasins',g.locator('[data-coche]').count()==n-1)
    g.evaluate("location.hash='promos'");g.wait_for_timeout(100);g.click('#mags-t');g.click("[data-g='']")
    # --- ma semaine
    g.evaluate("localStorage.clear()");jour('2026-12-26');g.evaluate("location.hash='semaine'");g.wait_for_timeout(200);v('semaine sans essai : un repas et le gain, le reste fermé',g.locator('#sem .jrs>li').count()==1 and g.locator('#sem .appel').count()==1 and g.locator('#sem [data-semliste]').count()==0)
    g.evaluate("location.hash='tarif'");g.wait_for_timeout(120);g.click("[data-essai='1']");g.wait_for_timeout(200);g.evaluate("location.hash='semaine'");g.wait_for_timeout(200);g.click('#regl summary')
    COCHON=re.compile('jambon|lardon|porc|saucisse|cordon|mini-pizza|soirée pizza|piccola|farcie',re.I);CHAIR=re.compile('viande|poulet|saumon|crevette|scampi|steak|haché|jambon|lardon|porc|saucisse|cordon|bolognaise|poisson',re.I)
    def nb(x): return float(re.sub(r'[^0-9,]','',x).replace(',','.'))
    def plan(): return g.evaluate("({repas:[...document.querySelectorAll('#sem .jrs>li')].map(l=>l.innerText),lignes:[...document.querySelectorAll('#sem .etapes .li')].map(l=>l.innerText),prix:[...document.querySelectorAll('#sem .etapes .li b')].map(l=>l.innerText),mags:[...document.querySelectorAll('#sem .etapes h2')].map(l=>l.innerText),tot:[...document.querySelectorAll('#sem .chiffres b')].map(l=>l.innerText),vide:!!document.querySelector('#sem .vide')})")
    kos=[]
    for pers in '1246':
        g.click(f"[data-sem='p'][data-v='{pers}']")
        for m in '123':
            g.click(f"[data-sem='m'][data-v='{m}']");x=plan()
            if x['vide'] or len(x['mags'])>int(m) or not 1<=len(x['repas'])<=5: kos.append((pers,m,x['mags'],len(x['repas'])))
            if abs(sum(map(nb,x['prix']))-nb(x['tot'][0]))>.02: kos.append(('total',pers,m,x['tot']))
    v('semaine : total juste, nombre de magasins respecté',not kos,kos)
    t1=nb(plan()['tot'][0]);g.click("[data-sem='p'][data-v='1']");v('semaine : une personne paie moins que six',nb(plan()['tot'][0])<t1)
    g.click("[data-sem='g'][data-v='porc']");x=plan();v('semaine sans porc',not any(COCHON.search(y) for y in x['repas']+x['lignes']),x)
    g.click("[data-sem='g'][data-v='viande']");x=plan();v('semaine sans viande ni poisson',not any(CHAIR.search(y.replace('pâtes','')) for y in x['repas']+x['lignes']),[y for y in x['repas']+x['lignes'] if CHAIR.search(y)])
    g.evaluate("location.hash='promos'");g.wait_for_timeout(150);v('goûts : tout le site suit',not any(M[i]['rayon']=='Viande et poisson' for i in ids(g)));g.evaluate("location.hash='semaine'");g.wait_for_timeout(100)
    for k in('porc','viande'): g.click(f"[data-sem='g'][data-v='{k}']")
    g.click("[data-sem='p'][data-v='2']");g.fill('#s-b','25');g.wait_for_timeout(700);x=plan();v('semaine : budget respecté',nb(x['tot'][0])<=25 and 'Il te reste' in g.inner_text('#sem'),x['tot']);g.fill('#s-b','');g.wait_for_timeout(700)
    n1=g.inner_text('#sem .jrs h3 >> nth=0');g.click('#sem .chg >> nth=0');v('semaine : changer un repas',n1 not in [h for h in g.locator('#sem .jrs h3').all_inner_texts()])
    g.click("[data-sem='p'][data-v='6']");x=plan();g.click('[data-semliste]');g.wait_for_timeout(200);v('semaine : même total dans ma liste',abs(nb(g.inner_text('#courses .chiffres b >> nth=0'))-nb(x['tot'][0]))<.02 and g.locator('[data-coche]').count()==len(x['lignes']))
    g.evaluate("window.open=(u)=>{window.vu=u};navigator.share=undefined;location.hash='semaine'");g.wait_for_timeout(200);g.click('[data-sempart]');v('semaine : partage',all(m in g.evaluate("decodeURIComponent(window.vu||'')") for m in x['mags']))
    for d,h in(('2026-12-26','19:00:00'),('2026-12-27','10:00:00'),('2026-12-31','18:30:00')):
        jour(d,h);g.evaluate("location.hash='semaine'");g.wait_for_timeout(150);j=g.inner_text('#sem .jour');v(f'semaine : jour de courses ouvrable, vu le {d}','dimanche' not in j and '1 janvier' not in j and '1er janvier' not in j,j)
    g.evaluate("location.hash='promos'");g.wait_for_timeout(100)
    # --- au magasin
    g.evaluate("localStorage.clear()");jour('2026-12-26');g.evaluate("location.hash='aumagasin'");g.wait_for_timeout(200)
    def ver(of,p,x='',y='',s='',u='g',n=''):
        g.fill('#c-n',n);g.click(f"[data-of='{of}']");g.fill('#c-p',p)
        if g.locator('#z-x:visible').count(): g.fill('#c-x',x)
        if g.locator('#z-y:visible').count(): g.fill('#c-y',y)
        g.fill('#c-s',s);g.select_option('#c-u',u);g.click('#f-verif>.btn');g.wait_for_timeout(40);return g.inner_text('#verdict').replace('\u202f',' ').replace('\xa0',' ')
    CAS=[(('1+1','3,50'),['Vraie promo','50 %','3,50 €','1,75 €']),(('2+1','4'),['Bonne remise','33 %','8,00 €','2,67 €']),(('3+1','2'),['Bonne remise','25 %','6,00 €','1,50 €']),(('1+2','9'),['Vraie promo','67 %','9,00 €','3,00 €']),(('2e','10'),['Bonne remise','25 %','15,00 €','7,50 €']),(('pc','10','20'),['Petite remise','20 %','8,00 €']),(('xy','3','2','7'),['Attention','7,00 €','3,50 €']),(('xy','6','2','6'),['Vraie promo','50 %']),(('0','2.99'),['Prix normal','2,99 €']),(('1+1','4','','','500','g'),['4,00 € le kilo']),(('0','1,50','','','1,5','L'),['1,00 € le litre'])]
    kos=[(c,r) for c,att in CAS for r in [ver(*c)] if not all(z in r for z in att)];v('vraie promo ? 11 calculs justes',not kos,kos)
    g.fill('#c-p','');g.click('#f-verif>.btn');v('vraie promo ? sans prix : on aide','2,99' in g.inner_text('#c-i') and g.evaluate("document.activeElement.id")=='c-p')
    g.select_option('#ou','Colruyt');ver('1+1','4',s='500',n='Café Lavazza Rossa');g.click('[data-pan]');ver('0','2',n='Pain');g.click('[data-pan]');x=g.inner_text('#pan').replace('\xa0',' ');v('panier en cours : total et gain','6,00 €' in x and '4,00 €' in x and 'Café Lavazza Rossa' in x,x[:200])
    x=ver('0','3',s='500',n='café lavazza rossa');v('sans essai : comparaison réservée à Premium','Premium' in x and 'le 26' not in x,x)
    g.click('[data-fini]');x=g.inner_text('#pan').replace('\xa0',' ');v('terminer : panier vidé, mois compté','6,00 € payés en 1 passage' in x and '0,00 €' in x,x[:300])
    g.evaluate("location.hash='tarif'");g.wait_for_timeout(100);g.click("[data-essai='1']");g.wait_for_timeout(150);g.evaluate("location.hash='aumagasin'");g.wait_for_timeout(100)
    x=ver('0','3',s='500',n='café lavazza rossa');v('carnet : déjà payé moins cher','déjà payé moins cher : 4,00 € le kilo, Colruyt, le 26 décembre' in x,x);v('produits semblables en promo ailleurs','Café Lavazza' in x and 'Jumbo' in x,x)
    x=ver('1+2','3',s='500',n='Café Lavazza Rossa');v('carnet : meilleur prix','Ton meilleur prix jusqu’ici' in x,x)
    c1=[y for y in B26 if y['magasin']=='Colruyt' and y['debut']<='2026-12-26'][0];g.evaluate(f"location.hash='promo={c1['id']}'");g.wait_for_timeout(200);g.click('#fiche [data-add]');g.keyboard.press('Escape');g.evaluate("location.hash='aumagasin'");g.wait_for_timeout(150);g.check(f"#pan [data-coche='{c1['id']}']");x=g.inner_text('#pan .chiffres b >> nth=0');v('ma liste au magasin : cocher ajoute au total',f"{c1['prix']:.2f}".replace('.',',') in x,x);v('le clavier reste sur la case cochée',g.evaluate("document.activeElement.dataset.coche")==c1['id'])
    g.click('[data-fini]');g.wait_for_timeout(100);v('terminer : sorti de la liste',c1['id'] not in g.evaluate("JSON.parse(localStorage['ristou-1']).liste") and '2 passages' in g.inner_text('#pan'))
    g.route('https://world.openfoodfacts.org/**',lambda r:r.fulfill(json={'product':{'product_name':'Nutella','brands':'Ferrero','quantity':'400 g'}} if '3017620422003' in r.request.url else {'status':0},headers={'access-control-allow-origin':'*'}))
    def code(c): g.click('#b-scan');g.wait_for_timeout(250);g.fill('#code',c);g.press('#code','Enter');g.wait_for_timeout(250)
    code('3017620422004');v('code-barres faux : refusé','pas complet' in g.inner_text('#sc-e'));g.keyboard.press('Escape');g.wait_for_timeout(80)
    code('3017620422003');v('code-barres : nom et contenu trouvés',g.input_value('#c-n')=='Nutella Ferrero' and g.input_value('#c-s')=='400' and g.input_value('#c-u')=='g',g.input_value('#c-n'))
    code('5400141000009' if False else '5410041001204');inc='inconnu' in g.inner_text('#c-i');g.fill('#c-n','Mon biscuit');g.click("[data-of='0']");g.fill('#c-p','2');g.click('#f-verif>.btn');g.click('[data-pan]');code('5410041001204');v('code inconnu : appris une fois, reconnu ensuite',inc and g.input_value('#c-n')=='Mon biscuit',g.input_value('#c-n'))
    # --- point du jour
    g.evaluate("location.hash='promos'");g.wait_for_timeout(150);x=g.inner_text('#point');fj=[y['id'] for y in B26 if y['debut']<='2026-12-26' and y['fin']<='2026-12-27' and not y.get('sansfin')];v('point du jour : ce qui finit',f'{len(fj)} finissent' in x and 'café' in x,x);g.click("[data-fil='f']");g.wait_for_timeout(100);v('point du jour : ouvre la bonne liste',sorted(ids(g))==sorted(fj));g.click("#types [data-t2='']")
    # --- lancement gratuit, accueil, données
    lancement(True);g.evaluate("localStorage.clear()");jour('2026-12-26');v('lancement : tout est ouvert sans rien activer',len(ids(g))==len(B26) and g.locator('#verrou .appel').count()==0)
    v('accueil des nouveaux : visible une fois',g.locator('.bienv').count()==1);g.click("[data-bi='f']");g.wait_for_timeout(200);v('accueil : ouvre les réglages de la famille',g.evaluate("location.hash==='#semaine'&&document.querySelector('#regl').open") and g.locator('#sem [data-semliste]').count()==1)
    g.click("[data-sem='p'][data-v='4']");g.evaluate("location.hash='promos'");g.wait_for_timeout(120);v('accueil : disparaît après un réglage',g.locator('.bienv').count()==0)
    g.evaluate("location.hash='tarif'");g.wait_for_timeout(120);x=g.inner_text('#v-tarif');v('page Premium pendant le lancement : claire, sans fausse démo','gratuit pendant le lancement' in x and 'Démonstration' not in x and 'essai' not in x.lower(),x[:300])
    jour('2027-02-20');g.evaluate("location.hash='aumagasin'");g.wait_for_timeout(150);v('deux mois plus tard : personne n’est bloqué',g.locator('#f-verif').is_visible() and g.locator('.appel:visible').count()==0)
    jour('2026-12-30');v('promos trop vieilles : on prévient',g.locator('#vieux').is_visible());jour('2026-12-27');v('promos fraîches : pas d’avertissement',not g.locator('#vieux').is_visible())
    g.evaluate("location.hash='vie'");g.wait_for_timeout(120)
    with g.expect_download() as dl: g.click('#d-exp')
    dl.value.save_as(W+'/sauve.json');g.click('#d-eff');v('tout effacer : demande une confirmation',g.evaluate("!!localStorage['ristou-1']") and 'Oui' in g.inner_text('#d-eff'));g.click('#d-eff');v('tout effacer : vraiment vide',g.evaluate("!localStorage['ristou-1']") and 'effacé' in g.inner_text('#d-msg'))
    g.set_input_files('#d-fic',W+'/sauve.json');g.wait_for_timeout(200);v('fichier remis : réglages retrouvés',g.evaluate("JSON.parse(localStorage['ristou-1']).sem.p")==4,g.inner_text('#d-msg'))
    open(W+'/faux.json','w').write('{"a":1}');g.set_input_files('#d-fic',W+'/faux.json');g.wait_for_timeout(200);v('mauvais fichier : refusé sans dégât','ne vient pas' in g.inner_text('#d-msg') and g.evaluate("JSON.parse(localStorage['ristou-1']).sem.p")==4)
    jour('2026-12-26')
    # --- largeurs, modes
    for w in(320,390,768,1360):
        g.set_viewport_size({"width":w,"height":850});de=[]
        for h in('promos','aumagasin','semaine','panier','alertes','liste','tarif','acces','vie'):
            g.evaluate(f"location.hash='{h}'");g.wait_for_timeout(100);o=g.evaluate("document.documentElement.scrollWidth-innerWidth");o>0 and de.append((h,o))
        v(f'largeur {w} : rien ne dépasse',not de,de)
    v('aucune erreur technique',not [e for e in er if 'promos.json' not in e],er)
    b.close()
print(ok,'réussis',ko,'ratés')

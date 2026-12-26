# usage : python3 -I maj.py ancien.json nouvelles.json AAAA-MM-JJ promos.json catalogue.json fiches.json
import json,re,sys,unicodedata
from datetime import date,timedelta
anc,neuf,J,out,CAT=json.load(open(sys.argv[1])),json.load(open(sys.argv[2])),sys.argv[3],sys.argv[4],json.load(open(sys.argv[5]))
FI=json.load(open(sys.argv[6]))["types"] if len(sys.argv)>6 else []
R=["Boissons","Alcool","Épicerie","Viande et poisson","Fruits et légumes","Frais","Surgelés","Hygiène et beauté","Linge et ménage","Maison","Électronique","Bébé et enfants","Animaux","Jouets"]
nm=lambda s:unicodedata.normalize("NFD",str(s or "")).encode("ascii","ignore").decode().lower()
slug=lambda s:re.sub(r"[^a-z0-9]+","-",nm(s)).strip("-")
def photo(p):
    n=nm(p["produit"]); ok=[k for k,v in CAT.items() if re.search(v["oui"],n) and not(v.get("non") and re.search(v["non"],n))]
    ok=[k for k in ok if CAT[k]["oui"]==CAT[ok[0]]["oui"]]; p.pop("photo",None)
    if ok and not p.get("sansphoto"): p["photo"]=ok[sum(map(ord,p["id"]))%len(ok)]
def fiche(p):
    n=nm(p["produit"]); return p.get("desc") or next((f["texte"] for f in FI if re.search(f["oui"],n) and not(f.get("non") and re.search(f["non"],n))),None)
def remise(m):
    m=nm(str(m or "").replace("−","-").replace("–","-"))
    r=re.search(r"(\d+)\s*\+\s*(\d+)\s*(gratuit|gratis|offert)",m)
    if r: return int(r[2])/(int(r[1])+int(r[2]))
    if re.search(r"\b2(e|eme|de|nd)\b",m):
        r=re.search(r"-\s*(\d+)\s*%",m)
        return int(r[1])/200 if r else .25 if "moitie prix" in m else None
    r=re.search(r"-\s*(\d+)\s*%",m); return int(r[1])/100 if r else None
def voir(b):
    try:
        p={k:b[k] for k in("magasin","produit","rayon","mecanique","detail","debut","fin","carte","mots","desc") if b.get(k)}
        if b.get("sansfin"): p.update(sansfin=True,debut=J,fin=(date.fromisoformat(J)+timedelta(2)).isoformat())
        d,f=date.fromisoformat(p["debut"]),date.fromisoformat(p["fin"]); x=float(b["prix"]); n=b.get("normal"); r=remise(p.get("mecanique"))
        if not(p["magasin"] and p["produit"]): return None,"nom"
        if d>f or p["fin"]<J or (f-d).days>100: return None,"dates"
        n=float(n) if n else round(x/(1-r),2) if r else 0
        if not 0<x<n: return None,"prix ou remise inconnus"
        if r is not None and abs(r-(1-x/n))>.03: return None,"prix et remise ne collent pas"
        if 1-x/n>.9: return None,"remise invraisemblable"
        if p.get("rayon") not in R: return None,"rayon"
        q=float(b.get("quantite") or 0)
        if q>0 and b.get("mesure") in("L","kg"): p["unite"]=f"{x/q:.2f} €/{b['mesure']}".replace(".",",")
        if b.get("cashback"):
            if abs(n-x-float(b["cashback"]))>.02: return None,"cashback faux"
            p["cashback"]=float(b["cashback"])
        if b.get("conseille"): p["conseille"]=True
        if b.get("sansphoto"): p["sansphoto"]=True
        p.setdefault("detail",""); p.update(prix=x,normal=n,releve=J); return p,None
    except (KeyError,ValueError,TypeError,AttributeError) as e: return None,f"champ {e}"
ids={(nm(p["magasin"]),nm(p["produit"])):p["id"] for p in anc}; fini={}; rej={}
for b in neuf:
    p,e=voir(b)
    if e: rej[e]=rej.get(e,0)+1; continue
    p["id"]=ids.get((nm(p["magasin"]),nm(p["produit"])),slug(p["magasin"]+"-"+p["produit"]))
    if p["id"] in fini and fini[p["id"]]["fin"]!=p["fin"]: p["id"]+="-"+p["fin"]
    fini[p["id"]]=p
n=len(fini)
for p in anc:
    if p["fin"]>=J: fini.setdefault(p["id"],p)
L=sorted(fini.values(),key=lambda p:-(1-p["prix"]/p["normal"]))[:600]
for p in L: photo(p)
for p in L: print("PHOTO",p["produit"],"=>",CAT[p["photo"]]["montre"] if p.get("photo") else "aucune","| FICHE",fiche(p) or "MANQUE")
print(f"{n} nouvelles ou confirmées, {len(L)-n} gardées, {sum(rej.values())} rejetées {rej}, {len({p['magasin'] for p in L})} magasins")
if n<20: sys.exit("ARRET : moins de 20 promos lues, ne rien mettre à jour")
open(out,"w").write("[\n"+",\n".join(json.dumps(p,ensure_ascii=False) for p in L)+"\n]\n")

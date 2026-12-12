# Cari efek suara CC0 di Freesound (halaman pencarian + pratinjau mp3). Ubah dict Q: nama -> kata kunci. Hasil: *.mp3 + sfx_sources.json (catat sumber).
import re, sys, json, time, urllib.request, urllib.parse, os
H={"User-Agent":"Mozilla/5.0"}
def get(u,binary=False):
    for k in range(3):
        try:
            d=urllib.request.urlopen(urllib.request.Request(u,headers=H),timeout=30).read()
            return d if binary else d.decode("utf8","ignore")
        except Exception as e: time.sleep(2)
    return None
Q={"jangkrik":"crickets night ambience","pasarpagi":"market crowd ambience morning","ayam":"rooster crow morning","langkah":"slow footsteps concrete","kertas":"paper bag rustle","lampu":"fluorescent light flicker buzz","lap":"cloth wiping table","whoosh":"soft whoosh transition","angin":"night wind light","piring":"plate spoon clink","jalanmalam":"distant traffic night city","motor":"motorcycle passing distance"}
out={}
for key,q in Q.items():
    url="https://freesound.org/search/?q="+urllib.parse.quote_plus(q)+"&f=license%3A%22Creative+Commons+0%22&s=score+desc"
    h=get(url)
    if not h: print(key,"search fail"); continue
    links=list(dict.fromkeys(re.findall(r'href="(/people/[^"/]+/sounds/\d+/)"',h)))[:6]
    got=False
    for l in links:
        p=get("https://freesound.org"+l)
        if not p: continue
        m=re.search(r'https://cdn\.freesound\.org/previews/[^"\']+?\.mp3',p)
        lic="Creative Commons 0" in p or "publicdomain/zero" in p
        dur=re.search(r'"duration"\s*:\s*([\d.]+)',p)
        t=re.search(r'<title>(.*?)</title>',p,re.S)
        if m and lic:
            b=get(m.group(0),True)
            if b and len(b)>8000:
                open(key+".mp3","wb").write(b)
                out[key]={"page":"https://freesound.org"+l,"title":(t.group(1).strip() if t else ""),"query":q,"bytes":len(b),"dur":dur.group(1) if dur else None}
                print(key,"OK",l,len(b),dur.group(1) if dur else ""); got=True; break
        time.sleep(1)
    if not got: print(key,"none",links[:2])
json.dump(out,open("sfx_sources.json","w"),indent=1,ensure_ascii=False)

import json, glob, collections, statistics
sites=["m.naver.com","vibecode.kr","quasarzone.com","eoltype.vercel.app","ridm.ai","vuln-04-planner.vercel.app","vuln-08-photo-outing.vercel.app"]
AUD=["viewport","document-title","meta-description","color-contrast","button-name","target-size","link-name","is-on-https","errors-in-console","image-alt","label"]
for s in sites:
    cats=collections.defaultdict(list); auds=collections.defaultdict(list); err=[]
    for f in sorted(glob.glob(f"out-{s}-*.json")):
        try: d=json.load(open(f))
        except Exception as e: err.append("bad"); continue
        if d.get("runtimeError"): err.append(d["runtimeError"].get("code"))
        for k,v in d["categories"].items(): cats[k].append(None if v["score"] is None else round(v["score"]*100))
        for a in AUD:
            x=d["audits"].get(a); auds[a].append(None if not x or x["score"] is None else (1 if x["score"]>=0.9 else 0))
    print(f"== {s} runs={len(cats.get('performance',[]))} err={err}")
    print("   ", {k:v for k,v in cats.items()})
    print("   ", {a:v for a,v in auds.items() if len(set(v))>1 or 0 in v})

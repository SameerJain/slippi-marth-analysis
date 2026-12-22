"""python situations.py baseline. Recompute decisions at laser, ledge and on platform."""
import gzip, json, sys
from pathlib import Path
import pandas as pd
folder=Path(sys.argv[1])
g=pd.read_csv(folder/'games.csv').set_index('id')
def groups(name):
    t=pd.read_csv(folder/(name+'.csv'))
    return t[t.complete].groupby('id')
hits, ledges, openings=map(groups,['hit','ledge','open'])
events=[]
for key,game in g.iterrows():
    m,o=json.load(gzip.open('frames/'+key+'.gz'))['rows']
    def add(f,kind,choice,frames):
        i=f+39
        def delay(r):
            return next((j-i for j in range(i+1,min(i+frames+1,len(r))) if r[j][3]>r[j-1][3]+.01),frames+1)
        x,y=delay(m),delay(o)
        events.append([game.file,key,f,round(i/60,2),kind,choice,x<y,y<x,min(x,y,frames+1)])
    if key in ledges.groups:
        for entry in ledges.get_group(key).itertuples():
            if entry.state!=29: continue
            states=[v[0] for v in m[entry.f+39:entry.f+69]]
            attack=next((a for a in states if 65<=a<=69),None)
            add(entry.f,'drop',{65:'nair',66:'fair',67:'bair',68:'uair',69:'dair'}.get(attack,'other'),60)
    if key in hits.groups and game.mu=='Falco':
        for hit in hits.get_group(key).itertuples():
            if hit.side!=0 or hit.move!='neutral-b': continue
            i=hit.f+39
            # First state outside damage, before the next damaging hit.
            state='still hit'
            for j in range(i+1,min(i+31,len(m))):
                if m[j][3]>m[j-1][3]+.01: break
                a=m[j][0]
                if 75<=a<=91: continue
                if a==14: continue
                state='shield' if 178<=a<=182 else 'jump' if 24<=a<=28 else 'dash' if a in (18,20,21) else 'attack' if 44<=a<=69 or a in (212,214) else 'other'
                break
            add(hit.f,'laser',state,45)
    if key in openings.groups:
        for entry in openings.get_group(key).itertuples():
            if entry.side!=1 or entry.end!=entry.end: continue
            i=entry.f+39
            j=int(entry.end)+39
            land=next((k for k in range(i+1,j) if o[k][2]>5 and not o[k][7] and o[k-1][7] and 14<=o[k][0]<252),None)
            if land is not None: add(land-39,'elevated landing','opponent',60)
s=pd.DataFrame(events,columns=['file','id','f','seconds','event','choice','take','deal','delay'])
s.to_csv(folder/'situations.csv',index=False)
print(s.groupby(['event','choice']).agg({'f':'size','take':'mean','deal':'mean'}).round(3))
dt=pd.to_datetime(g.date)
block=((g.opp!=g.opp.shift())|(g.mu!=g.mu.shift())|(dt.diff().dt.total_seconds()>900)).cumsum()
x=g[block.map(block.value_counts())>=2]
pd.concat([x.groupby(block).head(1).assign(order='first'),x.groupby(block).tail(1).assign(order='last')]).to_csv(folder/'rematches.csv')

"""python report.py events.ndjson output_directory (pandas)"""
import json, sys
from collections import defaultdict
from pathlib import Path
import pandas as pd

out = Path(sys.argv[2])
out.mkdir(exist_ok=True)
events = defaultdict(list)
with open(sys.argv[1], encoding='utf-8-sig') as stream:
    for line in stream:
        row = json.loads(line)
        events[row.pop('type')].append(row)
tables = {k: pd.DataFrame(v) for k,v in events.items()}
g = tables['game'].set_index('id').sort_values('date')
g['recent'] = g.file.str.slice(5,11) >= '202610'
g['month'] = g.file.str.slice(5,11)
g['minutes'] = g.N/3600
assert g.index.is_unique
for k,t in tables.items():
    if k != 'game':
        assert (t.f >= -39).all() and (t.f < t.id.map(g.N)-39).all()
        t['complete']=t.id.map(g.status)=='stock'
        t.to_csv(out/(k+'.csv'),index=False,float_format='%.4f')
def count(name,t):
    g[name] = t.groupby('id').size().reindex(g.index,fill_value=0)
for side,prefix in [(1,''),(0,'opp_')]:
    for event in ['open','death','edge','tech']:
        t = tables[event]
        t = t[t.side==side]
        count(prefix+event,t)
        if event=='open':
            count(prefix+'neutral',t[t.kind=='neutral-win'])
            count(prefix+'multi',t[t.multi])
            g[prefix+'damage'] = t.groupby('id').dmg.sum().reindex(g.index,fill_value=0)
        if event=='death':
            g[prefix+'percent'] = t.groupby('id').percent.sum().reindex(g.index,fill_value=0)
        if event=='edge':
            count(prefix+'edgekill',t[t.kill])
g[g.status!='stock'].drop(columns='win').to_csv(out/'unfinished.csv')
g=g[g.status=='stock'].copy()
assert (g.loc[g.win,'death']==4).all() and (g.loc[~g.win,'opp_death']==4).all()
g['wins']=g.win.astype(int)
g.to_csv(out/'games.csv')
def summary(x):
    s=x.sum(numeric_only=True)
    def rate(a,b):
        return round(a/b,4) if b else None
    return pd.Series(dict(games=len(x),wins=s.wins,neutral=rate(s.neutral,s.neutral+s.opp_neutral),
        neutral_n=s.neutral+s.opp_neutral,opens=s.open,dpo=rate(s.damage,s.open),against=rate(s.opp_damage,s.opp_open),
        multi=rate(s.multi,s.open),opk=rate(s.open,s.death),kills=s.death,lost=s.opp_death,
        take=rate(s.percent,s.death),lose=rate(s.opp_percent,s.opp_death),edge=rate(s.edgekill,s.edge),
        attempts=s.edge,recover=rate(s.opp_edge-s.opp_edgekill,s.opp_edge),returns=s.opp_edge,
        lc=rate(s.good,s.good+s.bad),landings=s.good+s.bad,grab=rate(s.grabs,s.grabs+s.fail),
        grabs=s.grabs+s.fail,tech=rate(s.opp_tech-s.miss,s.opp_tech),techs=s.opp_tech,
        closer=rate(s.closer,s.free),corner=rate(s.corner,s.free),wd=rate(s.wd,s.minutes),
        wl=rate(s.wl,s.minutes),dd=rate(s.dd,s.minutes)))
for col in ['opp','mu','stage','win','recent','month']:
    g.groupby(col).apply(summary).sort_values('games',ascending=False).to_csv(out/(col+'.csv'))
print(summary(g).to_dict())
print(g[['N','good','bad','miss','grabs','fail','spot','roll','minutes']].sum().to_dict())
tables={k:t[t.complete] for k,t in tables.items() if k!='game'}
assert tables['lc'].success.sum()==g.good.sum()
assert (tables['tech'].query('side==0').option=='miss').sum()==g.miss.sum()
a=tables['attack']
z=a[a.move.isin(['grab','rungrab'])]
print('checks',tables['lc'].success.value_counts().to_dict(), z.contact.value_counts().to_dict(),
      len(tables['tech'].query("side==0 and option=='miss'")),len(tables['throw']))

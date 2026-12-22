"""Run with python details.py baseline after report.py."""
import pandas as pd
from pathlib import Path
import sys
folder=Path(sys.argv[1])
g=pd.read_csv(folder/'games.csv').set_index('id')
def read(k):
    return pd.read_csv(folder/(k+'.csv')).join(g[['opp','mu','stage','win','N','recent']],on='id',how='inner')
def band(x):
    return pd.cut(x,[-1,30,70,100,130,999],right=False)
def show(x,by,cols,n=30):
    t=x.groupby(by,observed=True)
    print(pd.concat([t.size().rename('n'),t[cols.split()].mean()],axis=1).sort_values('n',ascending=False).head(n).round(3).to_string())
def outcomes(x):
    x['deal']=x.result=='deal'
    x['take']=x.result=='take'
    return x
a=outcomes(read('attack'))
b=a[a.free]
show(b,'move','contact block deal take advance')
show(b[b.move.isin(['grab','rungrab','fair','fsmash','dtilt'])],['move','advance'],'contact take')
show(b[b.move.isin(['grab','rungrab'])],'dd','contact take')
show(b[b.move.isin(['fair','fsmash','dtilt'])],['move',pd.cut(b.gap,[-1,12,24,36,1000])],'contact take')
show(b,[b.lead.clip(-1,1),b.stock.eq(1)],'contact take advance')
l=outcomes(read('lc'))
show(l,'move','success take')
show(l,'success','take deal')
t=outcomes(read('tech'))
show(t,['side','option'],'deal take near')
show(t[t.near],['side','option'],'deal take')
s=outcomes(read('shield'))
show(s[s.struck],'state','take deal duration',12)
show(outcomes(read('ledge')),'option','deal take')
r=outcomes(read('retreat'))
show(r,'cornered','take deal')
v=outcomes(read('throw'))
show(v,'option','deal regrab take')
show(v,band(v.opct),'deal regrab take')
show(v,['mu','option'],'deal regrab take',18)
e=read('edge')
e['usedjump']=e.jump>=0
e['dolphin']=e.up>=0
e['dance']=e.sideb>=0
show(e[e.side==0],['jumps',e.pct.ge(100)],'kill usedjump dolphin dance')
show(e,[e.side, e.ledges.gt(0)],'kill')
d=read('death')
show(d,['side','anim'],'percent delay')
show(d,'side','percent')
u=read('open')
n=u[u.kind=='neutral-win']
show(n,[n.lead.clip(-1,1),n.stock.eq(1)],'side')
show(n,[n.pct.ge(100),n.opct.ge(100)],'side')
show(n,n.f.gt(n.N/2),'side')
for side in [1,0]:
    w=u[u.side==side]
    show(w,'move','dmg multi kill',14)
    show(w,band(w.start),'dmg multi kill')
    show(w,'platform','dmg multi kill')
    print(w[w.kill].route.str.split().str[-1].value_counts().head(10).to_dict())
h=read('hit')
h['strong']=h.dmg>=19
h['idle']=(h.stickX.abs()<.2)&(h.stickY.abs()<.2)
h['moved']=h['shift']>1
show(h[(h.side==1)&(h.move=='fsmash')],pd.cut(h.dist,[-1,12,18,24,30,1000]),'strong dmg')
show(h[(h.side==0)&(h.lag>=4)],'move','idle moved',12)
print('repeat opponents')
print(g.opp.nunique(),g.groupby('opp').size().value_counts().to_dict())

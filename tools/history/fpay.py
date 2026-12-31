import pandas as pd,numpy as np
from itertools import product
W=pd.concat([pd.read_csv(f'nfl/w{y}.csv',low_memory=False,usecols=['player_id','player_display_name','position','team','opponent_team','season','week','season_type','fantasy_points','receptions','game_id']) for y in range(2016,2027)]);W=W[(W.season_type=='REG')&W.position.isin(['QB','RB','WR','TE'])&(W.week<=17)];W['fp']=W.fantasy_points.fillna(0)+.5*W.receptions.fillna(0);W.to_pickle('nfl.pkl')
A={'QB':13.7,'RB':6.9,'WR':6,'TE':4.3};R={'QB':12,'RB':30,'WR':32,'TE':12};pot=12*(200-15)
S=W.groupby(['player_id','season','position']).fp.agg(['mean','sum','size']).reset_index();L=[]
def dol(x,v):
    t=x.copy();t['v']=0.
    for ps,n in R.items():
        q=t[t.position==ps];t.loc[q.index,'v']=(q[v]-q[v].nlargest(n+1).min()).clip(lower=0)
    return 1+t.v*pot/t.v.sum()
for Y in range(2018,2027):
    a=S[S.season==Y-1].set_index('player_id');b=S[S.season==Y-2].set_index('player_id');a=a[a['size']>=4].copy();m=(a['sum']+4*a.position.map(A))/(a['size']+4);p=b['mean'].where(b['size']>=6).reindex(a.index);a['p']=np.where(p.notna(),.75*m+.25*p,m);a['d']=dol(a.reset_index(),'p').values
    t=S[S.season==Y].copy();t['r']=dol(t,'sum');r=t.set_index('player_id').r.reindex(a.index).fillna(0);a['r']=r.where(r>1,0);a['y']=Y;L.append(a)
L=pd.concat(L);import json;NM=W.groupby('player_id').player_display_name.first();EX={int(Y):[dict(n=NM[i],t='O',pos=[r.position],raw=round(float(r.d),2),got=round(float(max(0,r.r-1)),2)) for i,r in q.sort_values('p',ascending=False).groupby('position').head(75).iterrows()] for Y,q in L.groupby('y')};json.dump(EX,open('exf.json','w'));L=L[L.d>=2]
for ps in R:
    q=L[L.position==ps];f=min((((aa*q.d**bb-q.r)**2).mean(),round(aa,2),round(bb,2)) for aa,bb in product(np.arange(.3,4,.1),np.arange(.3,1.3,.05)))
    print(ps,len(q),f[1:],q.groupby(pd.cut(q.d,[2,8,15,25,40,90])).agg(paid=('d','mean'),got=('r','mean'),n=('d','size')).round(1).values.tolist())

for y0 in(2022,):
    for ps in R:
        q=L[(L.position==ps)&(L.y<=y0)];print('to',y0,ps,min((((aa*q.d**bb-q.r)**2).mean(),round(aa,2),round(bb,2)) for aa,bb in product(np.arange(.3,4,.1),np.arange(.3,1.3,.05)))[1:])

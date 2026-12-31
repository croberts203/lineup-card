import pandas as pd,numpy as np,json,re,unicodedata,sys
sys.argv=['x'];src=open('auc.py').read().split("if __name__")[0];exec(src)
R='/home/claude/lineup-card/';m=json.load(open(R+'mlb.json'));nf=json.load(open(R+'nfl.json'))
# --- is the three-year forecast better than the app's present one?
import itertools
def pairacc(x,y):
    i,j=np.triu_indices(len(x),1);a=x[i]-x[j];b=y[i]-y[j];k=(a!=0)&(b!=0);return ((a>0)==(b>0))[k].mean()
seed=json.load(open(R+'tools/mlb_seed.json'));V={k:v for k,v in seed['players'].items()}
V.update({q['id']:q['v'] for q in m['players'] if q['v']});r2=nm.key_mlbam.to_dict();T=S[S.y==2026].set_index('person')
for t,bat in(('B',1),('P',0)):
    pr=proj(2026,bat);d3=dollars(proj(2026,1),proj(2026,0),2026,posn(2026))[0 if bat else 1]
    # one-year version: last season alone, nudged to average, same dollar method
    L1=S[(S.y==2025)].set_index('person');d1=dollars(L1[L1.B_PA>0],L1[L1.P_OUT>0],2026,posn(2026))[0 if bat else 1]
    act=dollars(T[T.B_PA>0],T[T.P_OUT>0],2026,T[gc])[0 if bat else 1]
    ids=d3.nlargest(180 if bat else 110).index.union(d1.nlargest(180 if bat else 110).index);A=act.reindex(ids).fillna(0).values;print(t,'3yr',round(pairacc(d3.reindex(ids).fillna(1).values,A),3),'1yr',round(pairacc(d1.reindex(ids).fillna(1).values,A),3))
H={}
b27,p27=proj(2027,1),proj(2027,0);inv={('B' if 1 else 'P')+str(k):p for p,k in r2.items()};mlb2={str(k):p for p,k in r2.items()}
def r1(v):return [round(float(x),1) for x in v]
earn={}
for Y in range(2017,2027):
    t=S[S.y==Y].set_index('person');rb,rp=dollars(t[t.B_PA>0],t[t.P_OUT>0],Y,t[gc]);earn[Y]=(rb,rp)
B=pd.read_pickle('B.pkl');P=pd.read_pickle('P.pkl');B=B[B.y>=2017];P=P[P.y>=2017]
CT=json.load(open('coef.json'))
PK={'ANA01':'LAA','ARL02':'TEX (old)','ARL03':'TEX','ATL02':'ATL (old)','ATL03':'ATL','BAL12':'BAL','BOS07':'BOS','CHI11':'CHC','CHI12':'CWS','CIN09':'CIN','CLE08':'CLE','DEN02':'COL','DET05':'DET','HOU03':'HOU','KAN06':'KC','LOS03':'LAD','MIA02':'MIA','MIL06':'MIL','MIN04':'MIN','NYC20':'NYM','NYC21':'NYY','OAK01':'OAK','PHI13':'PHI','PHO01':'AZ','PIT08':'PIT','SAC01':'ATH','SAN02':'SD','SEA03':'SEA','SFO03':'SF','STL10':'STL','STP01':'TB','TAM02':'TB (2025)','TOR02':'TOR','WAS11':'WSH'}
def splits(x,y,e,hi):
    o={};f=lambda k,l:[[a,int(round(100*x.loc[g,y].sum()/max(x.loc[g,e].sum(),1e-6))),int(len(g))] for a,g in l]
    x=x.assign(tb=np.where(x.dome,'Dome',np.where(x.temp<60,'Below 60°',np.where(x.temp<70,'60s',np.where(x.temp<80,'70s',np.where(x.temp<90,'80s','90° and up'))))),mm=x.mon.map({4:'Apr',5:'May',6:'Jun',7:'Jul',8:'Aug',9:'Sep'}),hh=np.where(x.home,'Home','Away'),dn=np.where(x.daynight=='night','Night','Day'),al=np.where(x.alt>=5000,'Denver','Elsewhere'),pk=x.site.map(PK))
    order={'t':('tb',['Below 60°','60s','70s','80s','90° and up','Dome']),'m':('mm',['Apr','May','Jun','Jul','Aug','Sep']),'h':('hh',['Home','Away']),'d':('dn',['Day','Night'])}
    mn=8 if hi else 3
    for k,(c,l) in order.items():
        g=x.groupby(c).groups;v=f(c,[(a,g[a]) for a in l if a in g and len(g[a])>=mn])
        if len(v)>1:o[k]=v
    g=x.groupby('pk').groups;v=[q for q in f('pk',[(a,i) for a,i in g.items() if len(i)>=(15 if hi else 4)])];v.sort(key=lambda q:-q[1])
    if len(v)>=4:o['p']=v[:3]+v[-3:] if len(v)>=6 else v
    return o
B['w']=1;gb=dict(tuple(B.groupby('person')));gp=dict(tuple(P.groupby('person')))
P['good']=P.P_SO*.28-.55*(P.P_ER-P.P_OUT*4.1/27)+3;s=P.groupby(['person','y']).good;P['egood']=(s.transform('sum')-P.good+4*P.good.mean())/(s.transform('size')-1+4);gp=dict(tuple(P.groupby('person')))
for q in m['players']:
    pid=mlb2.get(q['id'][1:]);bat=q['id'][0]=='B'
    if not pid:continue
    h={};t=S[(S.person==pid)&(S.y>=2017)].sort_values('y')
    if bat:
        h['y']=[[int(a.y),int(a.B_PA),round(a.B_H/max(a.B_AB,1),3),int(a.B_HR),int(a.B_SB),int(a.B_R),int(a.B_RBI),int(round(max(0,earn[a.y][0].get(pid,1)-1)))] for a in t.itertuples() if a.B_PA>=30]
        if pid in b27.index:a=b27.loc[pid];h['j']=r1([a.B_AB,a.B_H,a.B_R,a.B_HR,a.B_RBI,a.B_SB,a.B_BB,a.B_HP,a.B_SF,a.B_TB])
        x=gb.get(pid)
    else:
        h['y']=[[int(a.y),round(a.P_OUT/3,1),round(a.P_ER*27/max(a.P_OUT,1),2),int(a.P_SO),int(a.P_W),int(a.P_SV),round((a.P_H+a.P_BB)*3/max(a.P_OUT,1),2),int(round(max(0,earn[a.y][1].get(pid,1)-1)))] for a in t.itertuples() if a.P_OUT>=20]
        if pid in p27.index:a=p27.loc[pid];v=q['s'];io=a.P_OUT;h['j']=r1([io,a.P_H+a.P_BB,a.P_ER,a.P_SO,a.P_W,a.P_SV,v[6]/max(v[0],1)*io,v[7]/max(v[0],1)*io])
        x=gp.get(pid)
    if x is not None and len(x)>=(60 if bat else 12):h.update(splits(x,'val' if bat else 'good','eval' if bat else 'egood',bat))
    H[q['id']]=h
# --- football
N=pd.read_pickle('nflc.pkl');N=N[N.season>=2017];W=pd.read_pickle('nfl.pkl');W=W[W.season>=2017]
A_={'QB':13.7,'RB':6.9,'WR':6,'TE':4.3};RR={'QB':12,'RB':30,'WR':32,'TE':12};pot=12*185;SS=W.groupby(['player_id','season','position']).fp.agg(['mean','sum','size']).reset_index();ED={}
for Y,t in SS.groupby('season'):
    t=t.copy();t['v']=0.
    for ps,n in RR.items():
        q=t[t.position==ps];t.loc[q.index,'v']=(q['sum']-q['sum'].nlargest(n+1).min()).clip(lower=0)
    t['e']=t.v*pot/t.v.sum();ED[Y]=t.set_index('player_id').e
gn=dict(tuple(N.groupby('player_id')));gs=dict(tuple(SS.groupby('player_id')))
for q in nf['players']:
    t=gs.get(q['id']);
    if t is None:continue
    h={'y':[[int(a.season),int(a.size_),round(a.mean_,1),int(round(ED[a.season].get(a.player_id,0)))] for a in t.rename(columns={'size':'size_','mean':'mean_'}).itertuples() if a.size_>=2]};x=gn.get(q['id'])
    if x is not None and len(x)>=16:
        x=x.assign(tb=np.where(x.dome,'Dome',np.where(x.temp<40,'Below 40°',np.where(x.temp<60,'40s and 50s',np.where(x.temp<75,'60 to 74°','75° and up')))),mm=x.mon.map({9:'Sep',10:'Oct',11:'Nov',12:'Dec'}),hh=np.where(x.home,'Home','Away'),wn=np.where(x.dome|x.wind.isna(),None,np.where(x.wind>=12,'Wind 12+','Calmer')),gr=np.where(x.surface.fillna('').str.contains('grass'),'Grass','Turf'))
        for k,c,l in(('t','tb',['Below 40°','40s and 50s','60 to 74°','75° and up','Dome']),('m','mm',['Sep','Oct','Nov','Dec']),('h','hh',['Home','Away']),('w','wn',['Calmer','Wind 12+']),('g','gr',['Grass','Turf'])):
            g=x.dropna(subset=[c]).groupby(c).groups;v=[[a,int(round(100*x.loc[g[a],'fp'].sum()/x.loc[g[a],'e'].sum())),len(g[a])] for a in l if a in g and len(g[a])>=3]
            if len(v)>1:h[k]=v
    H[q['id']]=h
json.dump({'from':2017,'to':2026,'players':H},open(R+'history.json','w'),separators=(',',':'),ensure_ascii=False)
import os;print(len(H),os.path.getsize(R+'history.json'));n={q['n']:q['id'] for q in m['players']}
for k in('Aaron Judge','Tarik Skubal','Bobby Witt Jr.'):print(k,H.get(n.get(k)))
# conditions table for the app
C={PK[k[2:]]:[round(CT['B:val'][k],3),round(CT['B:B_HR'][k],3),round(CT['P:P_ER'][k],3)] for k in CT['B:val'] if k[:2]=='p_' and '(' not in PK[k[2:]] and PK[k[2:]]!='OAK'};print(json.dumps(C))

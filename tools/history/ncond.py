import pandas as pd,numpy as np,warnings;warnings.filterwarnings('ignore')
W=pd.read_pickle('nfl.pkl');g=pd.read_csv('nfl/games.csv',low_memory=False);g=g[(g.season>=2016)&(g.game_type=='REG')]
W=W.merge(g[['game_id','gameday','gametime','home_team','roof','surface','temp','wind','stadium','stadium_id','location','home_rest','away_rest','weekday','div_game']],on='game_id',how='left');W['home']=(W.team==W.home_team)&(W.location=='Home');W['dome']=W.roof.isin(['dome','closed']);W['mon']=pd.to_datetime(W.gameday).dt.month
s=W.groupby(['player_id','season']).fp;W['e']=(s.transform('sum')-W.fp+3*W.position.map({'QB':13.7,'RB':6.9,'WR':6,'TE':4.3}))/(s.transform('size')-1+3);W=W[W.e>=6]
W['rest']=np.where(W.home,W.home_rest,W.away_rest);W['den']=W.stadium_id.eq('DEN00');o=W[~W.dome]
def sh(x,by,n):
    q=x.assign(k=by).groupby(['k','position']);print(n,(q.fp.sum()/q.e.sum()).unstack().round(3).assign(n=x.assign(k=by).groupby('k').size()).to_string())
sh(o,pd.cut(o.temp,[-20,20,32,45,60,75,85,110]),'temp');sh(o,pd.cut(o.wind,[-1,5,10,15,20,60]),'wind');sh(W,W.dome,'dome');sh(W,W.home,'home');sh(W,W.den&~W.team.eq('DEN'),'visitor at Denver');sh(W,W.den&W.team.eq('DEN'),'Broncos home');sh(W,W.surface.fillna('').str.contains('grass'),'grass');sh(W,W.mon,'month');sh(W,pd.cut(W.rest,[0,5,6,7,9,20]),'rest');sh(W,W.weekday,'day')
for n,s in(('home',W.home),('dome',W.dome),('cold',pd.Series(np.where(W.dome,None,np.where(W.temp<45,True,np.where(W.temp>60,False,None))),index=W.index)),('late',W.week>=11)):
    d=W.assign(s=s,o=W.season%2).dropna(subset=['s']);q=d.groupby(['player_id','o','s'])[['fp','e']].sum().unstack('s');c=d.groupby(['player_id','o','s']).size().unstack('s');r=q.fp/q.e;x=(r[True]-r[False]).where((c>=6).all(axis=1)).unstack('o').dropna();print('repeat',n,round(x[0].corr(x[1]),3),len(x))
W.to_pickle('nflc.pkl')

import pandas as pd,glob,re,numpy as np
use=['game.key','game.date','site.key','season.phase','team.alignment','team.key','opponent.key','person.key','slot','seq','B_G','B_PA','B_AB','B_R','B_H','B_TB','B_HR','B_RBI','B_BB','B_SO','B_HP','B_SF','B_SB','P_G','P_GS','P_W','P_SV','P_OUT','P_TBF','P_ER','P_H','P_BB','P_HR','P_SO','F_1B_G','F_2B_G','F_3B_G','F_SS_G','F_OF_G','F_C_G']
import os
D=pd.concat([pd.read_csv(f'dd/playing-{y}.csv',usecols=use) for y in range(2016,2027)]);D=D[D['season.phase']=='R']
D.columns=[c.replace('.key','').replace('.','_') for c in D.columns]
g=[]
for f in glob.glob('ev/*'):
    cur=None
    for l in open(f,encoding='latin1'):
        if l.startswith('id,'):cur={'game':l[3:].strip()};g.append(cur)
        elif l.startswith('info,'):
            p=l.strip().split(',',2)
            if p[1] in('temp','winddir','windspeed','daynight','sky','precip','starttime'):cur[p[1]]=p[2]
G=pd.DataFrame(g).drop_duplicates('game')
for c in('temp','windspeed'):G[c]=pd.to_numeric(G[c],errors='coerce')
G.loc[G.temp<=0,'temp']=np.nan;G.loc[G.windspeed<0,'windspeed']=np.nan
D=D.merge(G,on='game',how='left');D['date']=pd.to_datetime(D.game_date);D['y']=D.date.dt.year
R=pd.concat([pd.read_csv(f,usecols=['key_mlbam','key_retro','name_last','name_first','birth_year'],dtype=str) for f in glob.glob('reg/*.csv')]);R=R[R.key_retro.notna()&R.key_mlbam.notna()]
D=D.merge(R.rename(columns={'key_retro':'person'}),on='person',how='left');D['name']=D.name_first.fillna('')+' '+D.name_last.fillna('')
D.to_pickle('mlb.pkl');print(D.shape,D.groupby('y').game.nunique().to_dict(),'temp known',D.temp.notna().mean().round(3),'id',D.key_mlbam.notna().mean().round(4))
pk=pd.read_csv('parks.csv');s=D.groupby('site').agg(n=('game','nunique'),t=('temp','mean'),dome=('sky',lambda x:(x=='dome').mean())).reset_index().merge(pk[['PARKID','NAME','CITY']],left_on='site',right_on='PARKID').sort_values('n',ascending=False);print(s.head(48).round(2).to_string())

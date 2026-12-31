# Which conditions change what hitters and pitchers do? Rates against each player's own season level.
import pandas as pd,numpy as np,warnings;warnings.filterwarnings('ignore')
D=pd.read_pickle('mlb.pkl');D['home']=(D.site.str[:3]!='XXX')&(D.team_alignment==1);D['mon']=D.date.dt.month.clip(4,9)
ALT={'DEN02':5200,'PHO01':1086,'SAC01':30,'ATL03':1050,'ATL02':1050,'MIN04':815,'KAN06':750,'PIT08':730,'CLE08':650,'MEX02':7350,'CHI12':595,'CHI11':600,'MIL06':635,'DET05':600,'ARL02':550,'ARL03':550,'CIN09':490,'STL10':455}
D['alt']=D.site.map(ALT).fillna(50);D['dome']=(D.sky=='dome')
B=D[(D.B_PA>0)].copy();B['val']=.55*B.B_R+.55*B.B_RBI+1.6*B.B_HR+1.7*B.B_SB+.55*(B.B_H-.245*B.B_AB)
P=D[(D.P_GS==1)].copy();P['val']=.28*P.P_SO+1.1*P.P_W-.55*(P.P_ER-P.P_OUT*4.1/27)-.35*(P.P_H+P.P_BB-P.P_OUT*1.28/3)
B['era']=np.where(B.y<=2022,'fit','test')
def exp_(x,num,den,k):
    g=x.groupby(['person','y'])[[num,den]].transform('sum');m=x[num].sum()/x[den].sum();return (g[num]-x[num]+k*m)/(g[den]-x[den]+k)*x[den]
for c in('val','B_HR','B_SB','B_H','B_R','B_RBI'):B['e'+c]=exp_(B,c,'B_PA',150)
P['one']=1;P['bfe']=P.P_TBF
for c,d in(('val','one'),('P_SO','P_TBF'),('P_ER','P_OUT'),('P_HR','P_TBF')):P['e'+c]=exp_(P,c,d,{'one':5,'P_TBF':150,'P_OUT':150}[d])
def show(x,by,cols,name):
    g=x.groupby(by);r=pd.DataFrame({c:g[c].sum()/g['e'+c].sum() for c in cols});r['n']=g.size();print('\n'+name);print(r.round(3).to_string())
bcol=['val','B_HR','B_SB','B_H','B_R','B_RBI'];pcol=['P_SO','P_ER','P_HR'];o=B[~B.dome];po=P[~P.dome]
show(o,pd.cut(o.temp,[0,50,60,70,80,90,120]),bcol,'hitters by temp (outdoor)');show(po,pd.cut(po.temp,[0,50,60,70,80,90,120]),pcol,'pitchers by temp')
P['dv']=P.val-P.eval if False else P['val']-P['e'+'val'];print(P.groupby(pd.cut(P.temp,[0,50,60,70,80,90,120])).dv.mean().round(3).to_dict(),'home',P.groupby('home').dv.mean().round(3).to_dict())
show(B,'mon',bcol,'month');show(P,'mon',pcol,'pitch month');show(B,'home',bcol,'home');show(P,'home',pcol,'p home');show(B,'daynight',bcol,'day/night')
w=o[o.windspeed>=0].copy();w['wd']=np.where(w.windspeed<5,'calm',np.where(w.winddir.str.startswith('to'),'out',np.where(w.winddir.str.startswith('from'),'in',np.where(w.winddir=='unknown','unk','cross'))));w['wb']=pd.cut(w.windspeed,[-1,4,9,14,40]);show(w,['wd','wb'],['val','B_HR','B_R'],'wind')
show(B,'site',['val','B_HR','B_SB','B_R'],'park');
rest=B.sort_values(['person','date']);rest['gap']=rest.groupby(['person','y']).date.diff().dt.days;show(rest,pd.cut(rest.gap,[-1,0,1,2,4,9,30]),bcol,'days since last game')
R=P.sort_values(['person','date']);R['gap']=R.groupby(['person','y']).date.diff().dt.days;show(R,pd.cut(R.gap,[0,4,5,6,9,20,100]),pcol,'pitcher rest')
for c in('eval',):pass
B.to_pickle('B.pkl');P.to_pickle('P.pkl')

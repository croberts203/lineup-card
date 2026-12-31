import pandas as pd,numpy as np,json,warnings;warnings.filterwarnings('ignore')
B=pd.read_pickle('B.pkl');P=pd.read_pickle('P.pkl')
big=[s for s,n in B.site.value_counts().items() if n>1500];CITY={'DEN02':1}
def feat(x):
    F=pd.DataFrame(index=x.index);out=~x.dome;t=x.temp.clip(35,105);F['temp']=np.where(out,(t-73)/10,0)
    wd=x.winddir.astype(str);sp=x.windspeed.clip(0,25).fillna(0);F['windout']=np.where(out&wd.str.startswith('to'),sp/10,0);F['windin']=np.where(out&wd.str.startswith('from'),sp/10,0)
    F['home']=x.home*1.-.5;F['night']=(x.daynight=='night')*1.-.6;F['apr']=(x.mon==4)*1.;F['sep']=(x.mon==9)*1.
    for s in big:F['p_'+s]=(x.site==s)*1.
    return F
def ols(x,y,e,F,lam):
    e=e.clip(lower=1e-3).values;w=1/e;A=F.values*e[:,None];A=np.column_stack([e,A]);Y=(y.values-e);W=w[:,None];L=np.diag([0]+[lam[c[:2]=='p_'] for c in F.columns]);return np.linalg.solve(A.T@(A*W)+L,A.T@(Y*w))
RES={}
for nm,X,cs in(('B',B,['val','B_HR','B_SB','B_H','B_R','B_RBI']),('P',P,['P_SO','P_ER','P_HR'])):
    F=feat(X);tr=(X.y<=2022).values
    for c in cs:
        y=X[c];e=X['e'+c]
        b=ols(X[tr],y[tr],e[tr],F[tr],{True:300,False:1});m=1+b[0]+F.values@b[1:];q=~tr;ev=e[q].values;yv=y[q].values;pr=ev*m[q]
        base=((yv-ev*(1+b[0]))**2/ev.clip(1e-3)).mean();mod=((yv-pr)**2/ev.clip(1e-3)).mean()
        ba=ols(X,y,e,F,{True:300,False:1});RES[nm+':'+c]={'b0':float(ba[0]),**{k:round(float(v),4) for k,v in zip(F.columns,ba[1:])}}
        dec=pd.DataFrame({'m':m[q]/(1+b[0]),'e':ev*(1+b[0]),'y':yv});g=dec.groupby(pd.qcut(dec.m,5));r=(g.y.sum()/g.e.sum()).round(3).tolist();mm=g.m.mean().round(3).tolist()
        print(nm,c,'test: predicted',mm,'actual',r,'mse gain %',round(100*(1-mod/base),3),{k:round(v,3) for k,v in RES[nm+':'+c].items() if not k.startswith('p_')},'Coors',RES[nm+':'+c]['p_DEN02'])
json.dump(RES,open('coef.json','w'))
print('value parks',sorted(((k[2:],round(v,3)) for k,v in RES['B:val'].items() if k[:2]=='p_'),key=lambda x:-x[1]))
# do personal splits repeat? residual after league model, odd vs even years
def rel(X,c,split,minn,key):
    F=feat(X);co=RES[key];m=1+co['b0']+F.values@np.array([co[k] for k in F.columns]);d=pd.DataFrame({'p':X.person,'o':X.y%2,'s':split,'y':X[c].values,'e':X['e'+c].values*m}).dropna(subset=['s'])
    g=d.groupby(['p','o','s'])[['y','e']].sum().unstack('s');n=d.groupby(['p','o','s']).size().unstack('s');r=(g['y']/g['e']);k=r.columns.tolist();x=(r[k[1]]-r[k[0]]).where((n>=minn).all(axis=1)).unstack('o').dropna();return round(x[0].corr(x[1]),3),len(x),x.values.std().round(3)
hot=pd.Series(np.where(B.dome,None,np.where(B.temp>=80,'b_hot',np.where(B.temp<=66,'a_cool',None))),index=B.index);S={'temp':hot,'home':B.home.map({False:'a',True:'b'}),'night':B.daynight.map({'day':'a','night':'b'}),'half':pd.Series(np.where(B.mon<=6,'a','b'),index=B.index)}
for k,s in S.items():print('hitter',k,rel(B,'val',s,60,'B:val'),'HR',rel(B,'B_HR',s,60,'B:B_HR'))
S={'temp':pd.Series(np.where(P.dome,None,np.where(P.temp>=80,'b',np.where(P.temp<=66,'a',None))),index=P.index),'home':P.home.map({False:'a',True:'b'}),'night':P.daynight.map({'day':'a','night':'b'}),'half':pd.Series(np.where(P.mon<=6,'a','b'),index=P.index)}
for k,s in S.items():print('pitcher',k,'K',rel(P,'P_SO',s,14,'P:P_SO'),'ER',rel(P,'P_ER',s,14,'P:P_ER'))

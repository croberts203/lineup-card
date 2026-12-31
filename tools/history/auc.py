import pandas as pd,numpy as np
D=pd.read_pickle('mlb.pkl')
D['QS']=((D.P_GS==1)&(D.P_OUT>=18)&(D.P_ER<=3))*1
bc=['B_PA','B_AB','B_R','B_H','B_HR','B_RBI','B_SB','B_BB','B_HP','B_SF','B_TB'];pc=['P_OUT','P_W','P_SV','P_SO','P_ER','P_H','P_BB','P_GS','P_G','P_TBF'];gc=['F_1B_G','F_2B_G','F_3B_G','F_SS_G','F_OF_G','F_C_G']
S=D.groupby(['person','y'])[bc+pc+gc].sum().reset_index();nm=D.groupby('person')[['name','birth_year','key_mlbam']].first();S=S.merge(nm,left_on='person',right_index=True);S['age']=S.y-S.birth_year.astype(float)
S.to_pickle('seas.pkl')
SC={2020:162/60}
def proj(Y,bat):
    cs=bc if bat else pc;v='B_PA' if bat else 'P_OUT';rows=[]
    P={k:S[(S.y==Y-k)&(S[v]>0)].set_index('person') for k in(1,2,3)}
    ids=set(P[1].index)|set(P[2].index)|set(P[3].index);w={1:5,2:4,3:3} if bat else {1:3,2:2,3:1}
    lg={};a=pd.DataFrame(0.,index=sorted(ids),columns=cs);W=pd.Series(0.,index=a.index);VL={}
    for k,q in P.items():
        x=q[cs].reindex(a.index).fillna(0);a+=w[k]*x;W+=w[k]*x[v];sc=SC.get(Y-k,1);VL[k]=x[v]*sc
    mu=a.sum()/a[v].sum();reg=1200 if bat else 400*1.0*(1 if bat else 1)
    r=(a.add(mu*reg,axis=1)).div(W+reg,axis=0)
    gs=(a.P_GS/(a.P_G.clip(lower=1))) if not bat else None
    ag=S[S.person.isin(a.index)].groupby('person').birth_year.first().astype(float).reindex(a.index);yo=(Y-ag).fillna(28)-28
    def vl(q):return (.55*q.B_R+.55*q.B_RBI+1.6*q.B_HR+1.7*q.B_SB+.55*(q.B_H-.245*q.B_AB)) if bat else (.28*q.P_SO-.55*(q.P_ER-q.P_OUT*4.1/27)-.35*(q.P_H+q.P_BB-q.P_OUT*1.28/3))
    w3={1:3,2:2,3:1};num=0;den=0
    for k_,q in P.items():num=num+w3[k_]*vl(q).reindex(a.index).fillna(0)*SC.get(Y-k_,1);den=den+w3[k_]*VL[k_]
    k0=300 if bat else 120;m0=.20648 if bat else .08342;rt=((num+k0*m0)/(den+k0)-m0)*1000;short=(pd.concat([VL[2],VL[3]],axis=1).max(axis=1)-VL[1]).clip(lower=0)
    f=lambda c:(c[0]*VL[1]+c[1]*rt+c[2]*short+c[3]*short*rt/100+c[4]*yo+c[5]).clip(lower=10)
    vol=f([.7293,.6612,.1891,.1696,-12.6638,56.01]) if bat else f([.5262,.7932,.0088,.0238,-6.6678,123.0833]).where(gs>.5,f([.577,.255,.1084,-.0024,-3.2982,25.0125]))
    out=r.mul(vol,axis=0);out[v]=vol
    if not bat:out['P_SV']=a.P_SV/w[1]*0.55;out['P_GS']=gs*30
    ag=S[S.person.isin(a.index)].groupby('person').birth_year.first().astype(float);age=Y-ag;adj=pd.Series(1+np.where(age<29,.006*(29-age),-.003*(age-29)),index=ag.index).fillna(1)
    for c in(['B_R','B_H','B_HR','B_RBI','B_SB','B_BB','B_TB'] if bat else ['P_SO','P_W','P_SV']):out[c]*=adj.reindex(out.index)
    return out
def posn(Y):
    x=S[S.y.isin([Y-1])].set_index('person')[gc];return x
def dollars(b,p,Y,bp,T=12,B=260,nh=10,np_=9,bench=5,split=.66):
    # five by five, z above replacement; hitters by scarcest position
    def z(t,vals,rate,vol,pool):
        top=t.nlargest(pool,vol);s=pd.Series(0.,index=t.index)
        for _ in range(3):
            s=pd.Series(0.,index=t.index)
            for c,sg in vals.items():s+=sg*(t[c]-top[c].mean())/top[c].std()
            for (n,d),sg in rate.items():
                m=top[n].sum()/top[d].sum();x=t[n]-m*t[d];s+=sg*(x-x[top.index].mean())/x[top.index].std()
            top=t.loc[s.nlargest(pool).index]
        return s
    zb=z(b,{'B_R':1,'B_HR':1,'B_RBI':1,'B_SB':1},{('B_H','B_AB'):1},'B_PA',T*(nh+2));p=p.assign(hb=p.P_H+p.P_BB);zp=z(p,{'P_W':1,'P_SV':1,'P_SO':1},{('P_ER','P_OUT'):-1,('hb','P_OUT'):-1},'P_OUT',T*(np_+2))
    # replacement by position
    pos={'C':('F_C_G',1),'1B':('F_1B_G',1),'2B':('F_2B_G',1),'3B':('F_3B_G',1),'SS':('F_SS_G',1),'OF':('F_OF_G',3)};el={}
    for k,(c,n) in pos.items():
        q=bp[c].reindex(zb.index).fillna(0);el[k]=set(q[q>=10].index)
    left={k:n*T for k,(c,n) in pos.items()};left['U']=2*T;order=['C','SS','2B','3B','1B','OF','U'];rest=[]
    for i in zb.sort_values(ascending=False).index:
        s=next((k for k in order if left[k]>0 and (k=='U' or i in el[k])),None)
        if s:left[s]-=1
        else:rest.append(i)
        if len(rest)>400:break
    rep={k:max((zb[i] for i in rest if k=='U' or i in el[k]),default=0) for k in order}
    vb=pd.Series({i:zb[i]-min([rep['U']]+[rep[k] for k in pos if i in el[k]]) for i in zb.index});vp=zp-zp.nlargest(T*np_+1).min()
    vb=vb.clip(lower=0);vp=vp.clip(lower=0);tot=T*(B-nh-np_-bench);
    return 1+vb*tot*split/vb.sum(),1+vp*tot*(1-split)/vp.sum()
if __name__=='__main__':
    L=[];EX={};PP={'C':'F_C_G','1B':'F_1B_G','2B':'F_2B_G','3B':'F_3B_G','SS':'F_SS_G','OF':'F_OF_G'}
    for Y in range(2019,2027):
        if Y==2020:continue
        b,p=proj(Y,1),proj(Y,0);bp=posn(Y);db,dp=dollars(b,p,Y,bp);t=S[S.y==Y].set_index('person');bpn=t[gc]
        rb,rp=dollars(t[t.B_PA>0],t[t.P_OUT>0],Y,bpn)
        EX[Y]=[dict(n=nm.name[i],t='B',pos=[k for k,c in PP.items() if bp[c].reindex([i]).fillna(0).iloc[0]>=10] or ['Util'],raw=round(float(db[i]),2),got=round(float(max(0,rb.get(i,0)-1)),2)) for i in db.nlargest(330).index]+[dict(n=nm.name[i],t='P',pos=['SP'] if p.P_GS[i]>=8 else ['RP'],raw=round(float(dp[i]),2),got=round(float(max(0,rp.get(i,0)-1)),2)) for i in dp.nlargest(220).index]
        for T_,d,r in(('H',db,rb),('P',dp,rp)):
            q=pd.DataFrame({'d':d,'r':r.reindex(d.index).fillna(0)});q.loc[q.r<=1,'r']=0;q['T']=T_;q['y']=Y;q['name']=nm.name.reindex(q.index);q['rp']=(p.P_GS.reindex(q.index)<5) if T_=='P' else False;L.append(q[q.d>1.01])
    L=pd.concat(L);L.to_pickle('auc.pkl')
    H='52 49 49 43 42 42 38 37 37 36 36 36 36 35 33 31 30 30 29 29 28 28 27 27 26 26 25 25 25 25 23 23 21 21 21 20 19 19 18 18 17 17 17 16 16 16'.split()+['15']*6+['13']*6+['12']*6+['11']*6+['10']*5+['9']*9+['8']*7+['7']*7+['6']*11+['5']*11+['4']*10+['3']*4+['2']*17+['1']*16
    P='31 31 29 23 23 21 21 20 20 19 19 18 18 18 17'.split()+['16']*7+['15']*3+['14']*3+['13']*4+['12']*3+['11']*5+['10']*4+['9']*7+['8']*5+['7']*6+['6']*5+['5']*3+['4']*10+['3']*8+['2']*10+['1']*9
    M={'H':np.array(H,float),'P':np.array(P,float)};print('market split',M['H'].sum(),M['P'].sum(),M['H'].sum()/(M['H'].sum()+M['P'].sum()),len(H),len(P))
    L['rk']=L.groupby(['y','T']).d.rank(ascending=False,method='first').astype(int)
    for T_ in 'HP':
        q=L[(L['T']==T_)&(L.rk<=len(M[T_]))].copy();q['m']=M[T_][q.rk-1]
        print(T_,'corr rank',q.d.corr(q.r,method='spearman').round(3));print(q.groupby(pd.cut(q.m,[0,1,3,6,10,15,20,28,35,60])).agg(n=('d','size'),market=('m','mean'),mine=('d','mean'),got=('r','mean'),med=('r','median'),bust=('r',lambda x:(x<=1).mean())).round(2).to_string());q['win']=q.r>=q.m;print('earned at least price',q.groupby(pd.cut(q.m,[0,3,10,20,30,60])).win.mean().round(2).to_dict())
    print(L[L['T']=='P'].groupby('rp')[['d','r']].agg(['mean','size']).round(1));print(L[L.y==2026].nlargest(22,'d').round(0).to_string())

    import json;json.dump(EX,open('ex.json','w'))
    for T_ in 'HP':
        q=L[(L['T']==T_)&(L.d>=2)];x=np.log(q.d);best=None
        from itertools import product
        for a,b in product(np.arange(.6,4,.1),np.arange(.3,1.2,.05)):
            e=((a*q.d**b-q.r)**2).mean()
            if best is None or e<best[0]:best=(e,a,b)
        print(T_,'payoff got = a*d^b',best)

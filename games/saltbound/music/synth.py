import numpy as np, scipy.signal as sig, pyloudnorm as pyln
import math, os, sys, subprocess, functools
from numpy import sin, cos, tanh, exp, log, pi
S=32000
M=pyln.Meter(S)
R=np.random.default_rng(5039)
tau=2*pi
def sec(d): return round(d*S)
def time(d): return np.arange(sec(d))/S
def ds(a,c): return np.exp(-a/c)
def f(note): return 440*2**((note-69)/12)
def noise(d): return R.standard_normal(sec(d))
def pan(x,p): return (x[:,None]*np.array([math.sqrt((1-p)/2),math.sqrt((1+p)/2)]))
def filter(x,cut,kind='lowpass',order=2): return sig.sosfilt(sig.butter(order,cut,btype=kind,fs=S,output='sos'),x,axis=0)
def lp(x,cut,order=2):return filter(x,cut,'lowpass',order)
def hp(x,cut,order=2):return filter(x,cut,'highpass',order)
def bp(x,lo,hi,order=2):return filter(x,(lo,hi),'bandpass',order)
def norm(x):
    den=np.sqrt(np.mean(x*x))
    return x/max(.00001,den)
def noiseband(t,low,high):return norm(bp(R.standard_normal(len(t)),low,high))
def phase(x):return np.cumsum(x)*tau/S
def att(t,d):return np.minimum(1,t/d)
def env(t,a,d,l,r):
    return (1-exp(-t/a))*(l+(1-l)*ds(t,d))*np.minimum(1,np.maximum(0,(t[-1]-t)/r))**2
def strike(t,b,drop,curve):
    return sin(tau*b*(t+drop*curve*(1-ds(t,curve))))
def rms(y):return 20*np.log10(np.mean(y*y)**.5+1e-8)
def peak(y):return 20*np.log10(np.max(np.abs(y))+1e-8)
def show(name,y):
    bands=[30,60,120,250,500,1000,2000,4000,8000,14500]
    print(name,len(y)/S, 'rms %4.1f  peak %4.1f  lu %4.1f'%(rms(y),peak(y),M.integrated_loudness(y) if len(y)>S*.4 else 0), 'bands', ' '.join('%3.0f'%rms(bp(y,l,h)) for l,h in zip(bands,bands[1:])), round(np.corrcoef(y.T)[0,1],2) if y.ndim>1 else '', flush=True)
def save(name,y,br='112k'):
    show(name,y)
    m=1 if y.ndim==1 else 2
    p=os.path.join(os.environ['out'],name+'.mp3')
    subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ac',str(m),'-ar',str(S),'-i','-','-codec:a','libmp3lame','-b:a',br,'-metadata','artist=Saltbound','-metadata','title='+name.replace('-',' ').title(),p],input=np.array(y,dtype='f4').tobytes(),check=True)

def add(y,x,index):
    start=index%len(y)
    upto=min(len(y)-start,len(x))
    y[start:start+upto]+=x[:upto]
    if upto<len(x): y[:len(x)-upto]+=x[upto:]

def room(y,length,cut,wet,loop=True):
    t=time(length)
    result=y.copy()
    mono=y.mean(axis=1)
    for i in range(2):
        ir=lp(R.standard_normal(len(t)),cut)*ds(t,length*.17)*att(t,.04)
        ir=ir/np.linalg.norm(ir)
        for e in [.028,.047,.078,.111,.176]:
            ir[sec(e+R.uniform(-.007,.008))]+=R.uniform(.21,.38)
        sound=sig.oaconvolve(hp(mono,190),ir)
        result[:,i]+=wet*sound[:len(y)]
        if loop: result[:len(sound)-len(y),i]+=wet*sound[len(y):]
    return result

def echo(y,dt,feedback=.39,loop=True):
    result=y.copy()
    for i in range(1,5):
        e=lp(hp(y[:,::-1] if i%2 else y,230),4200/i)
        e[:,i%2]*=.18
        n=sec(dt*i)
        if loop: add(result,e*feedback**i,n)
        else:result[n:]+=e[:-n]*feedback**i
    return result

def master(y,target,release=.19):
    # Broadband compression with parallel dry transient, soft clipping.
    y=lp(hp(y,31),13900)
    n=sec(.008)
    amp=np.abs(y).max(axis=1).reshape(-1)
    avg=np.sqrt(sig.lfilter([1/n],[1,-(1-1/n)],amp**2))
    env=np.maximum(avg,np.roll(avg,-sec(.003)))
    amount=np.maximum(env/np.quantile(avg,.67),1)**-.53
    y*=lp(amount,10,1)[:,None]
    y*=10**((target-M.integrated_loudness(y))/20)
    y=.84*tanh(y/.84)
    n=min(sec(.006),len(y)//2)
    y[:n]*=np.linspace(0,1,n)[:,None]
    y[-n:]*=np.linspace(1,0,n)[:,None]
    return y.astype('f4')

def bass(note,d):
    t=time(d+.052)
    q=t*f(note)+.12*(1-ds(t,.005))
    x=sin(tau*q)*.90+sin(2*tau*q)*.53
    for i in range(3,14):
        x+=.85/i*sin(tau*i*q+.2)*(ds(t,.073)+.35)
    x=tanh(x*1.4)+.25*sin(tau*q)
    return hp(x,32)*env(t,.003,.18,.62,.053)

def pad(note,d):
    t=time(d+.63)
    x=np.zeros((len(t),2))
    for i in range(4):
        p=(i-1.5)*.54
        q=tau*(f(note+R.uniform(-.113,.113))*(1+.002*p)*t+.03*sin(R.uniform(1.7,4.8)*t)+R.uniform(0,1))
        y=sin(q)+.51*sin(2*q+.15)+.20*sin(3*q)+.17*sin(4*q)+.12*sin(5*q)+.079*sin(6*q)
        x+=pan(y,p)
    return hp(lp(x,2100),128)*(.66*env(t,.27,.75,.81,.72))[:,None]

def chime(note,d):
    t=time(d+.86)
    q=t*tau*f(note)
    x=(sin(q+.7*ds(t,.093)*sin(q*3.012))+.54*sin(2*q+.03)+.36*sin(3.008*q)*ds(t,.13)+.27*sin(q*2.67)*ds(t,.052))
    x+=.06*noiseband(t,1000,7000)*ds(t,.012)
    return x*env(t,.001,.36,.04,.55)

def lead(note,d,voice):
    t=time(d+.216)
    q=f(note)*(t-.00045*(1-ds(t,.022)))+.012*sin(tau*4.81*t)*att(t,.25)
    q*=tau
    a=.018 if voice=='horn' else .007
    x=np.zeros_like(q)
    # Detuned single reed opening into brass
    for m in range(1,10):
        c=m**(-1.12) * (.58 if m%2==0 else 1)
        if voice=='horn': c=min(.9,m**(-.86))
        x+=c*(sin(m*q)+.45*sin(m*(q*1.005+.36))+.37*sin(m*(q*.995-.36)))*(.61+.39*ds(t,.27) if m>3 else 1)
    x+=.04*noiseband(t,500,1900)*ds(t,.08)
    return hp(lp(tanh(x*1.24),3200),100)*env(t,a,.31,.68,.22)

@functools.lru_cache(maxsize=96)
def guitar(note,d,palm):
    release=.055 if palm else .185
    t=time(d+release)
    out=[]
    for k in range(2):
        x=np.zeros_like(t)
        for delta in [0,7,12]:
            q=tau*(t+.00055*(1-ds(t,.023)))*f(note+delta+R.uniform(-.09,.09))+R.uniform(-.25,.25)
            for i in range(1,16):
                partial=sin(q*(i+.00028*i**2))*sin(i*1.53)
                x+=partial*(i**-.83)*ds(t,(.28 if palm else 3)/i)
        x+=.25*noiseband(t,730,4800)*ds(t,.014)
        x=hp(x,77)
        y=tanh(5.2*x+.58*sin(q/2))
        y=.46*y+.42*bp(y,720,2750)+.24*bp(y,137,275)
        y=hp(lp(y,4520,4),95)
        out.append(y*env(t,.001,.09,.68 if not palm else .25,release))
    return np.column_stack(out)

@functools.lru_cache(maxsize=128)
def drum(name):
    if name=='kick':
        t=time(.45)
        x=strike(t,53,3.06,.015)*ds(t,.12)+.22*strike(t,111,2.2,.024)*ds(t,.037)
        x+=.28*noiseband(t,1600,5400)*ds(t,.011)
        return tanh(1.6*x)*env(t,.0004,.12,.74,.06)
    if name=='snare':
        t=time(.40)
        x=(strike(t,178,.56,.021)+.37*strike(t,316,.38,.017))*ds(t,.063)
        x+=.35*noiseband(t,500,2900)*ds(t,.095)+.41*noiseband(t,2600,11300)*ds(t,.083)
        x+=.21*noiseband(t,1440,4800)*ds(t,.031)
        return tanh(x*1.34)*env(t,.00046,.24,.76,.09)
    if name in ('hat','crash','open'):
        d={'hat':.085,'open':.31,'crash':2.2}[name]
        t=time(d)
        x=noiseband(t,5900,14200)+.36*noiseband(t,3300,7800)
        for hz in (3701,4122,5321,9706,11620):x+=.15*sin(tau*t*hz)
        return x*env(t,.0007,d*.22,0,d*.31)
    if name=='chain':
        t=time(.43)
        x=sum(sin(tau*t*hz+R.random()*6)*ds(t,R.uniform(.032,.12)) for hz in (546,1101,1534,2893,2921,3398,4201))
        x+=noiseband(t,1200,8500)*ds(t,.077)
        return tanh(.44*x)*env(t,.001,.19,.21,.12)
    if name=='anvil':
        t=time(1.26)
        x=sum((sin(tau*t*hz)+.56*sin(tau*t*hz*1.007))*ds(t,R.uniform(.092,.47)) for hz in (122,231,353,870,912,1433))
        x+=noiseband(t,320,2500)*ds(t,.11)
        return tanh(.65*x)*env(t,.001,.18,.28,.346)
    if name=='wash':
        t=time(1.8)
        x=noiseband(t,480,5000)*att(t,1.8)**2+noiseband(t,3000,13000)*att(t,1.8)**6
        return x*att(t,1.71)*att(t[::-1],.034)
    if name=='tom':
        t=time(.60)
        x=strike(t,94,.47,.13)+.56*strike(t,161,.67,.055)
        x+=.26*noiseband(t,460,3700)*ds(t,.022)
        return tanh(x)*env(t,.001,.15,.0,.11)
    raise ValueError(name)

def buoy(note,life):
    t=time(life)
    q=tau*t*f(note)
    x=np.zeros_like(t)
    for m,a,d in [(1,1,.8),(1.996,.67,.8),(2.397,.31,.33),(3.001,.4,.65),(4.194,.37,.26),(5.38,.35,.15),(6.89,.28,.17),(8.2,.16,.164),(9,.12,.05)]:
        x+=a*sin(q*m)*ds(t,d*.97)
        x+=a*.69*sin(q*m*1.004)*ds(t,d*.79)
    x+=.26*noiseband(t,1400,4500)*ds(t,.012)
    return hp(tanh(.71*x),96)*env(t,.001,.5,.82,.31)

def hornline(note,d):
    t=time(d)
    x=np.zeros((len(t),2))
    for delta in [-.04,.07,.013]:
        q=f(note+delta)*(t-.018*(1-ds(t,.15)))+.014*sin(tau*4.75*t)
        for i in range(1,15):
            x+=pan(sin(q*tau*i)*(i**-.96)*env(t,.13+.036*i,.4,.68,.41),delta*8)
    return lp(hp(tanh(x*.42),104),2600)

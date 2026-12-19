# Rebuild a cue from this directory with out=../public/audio python score.py lock-nine
# Requires NumPy, SciPy, pyloudnorm and FFmpeg. Run foley.py for the effects bank.
# Combat files contain equal-length score and intensity stems, end to end.
from synth import *
# Tide tables (D minor, voicings relative to middle D minus one octave)
voicings={
 'd':(0,[0,7,10,15]), # D minor 7
 'n':(0,[0,3,7,14]), # D minor 9
 'b':(-4,[-4,0,3,7]), # Bbmaj7
 'f':(3,[0,3,7,10]), # F6
 'c':(-2,[-2,2,5,10]), # C
 's':(-2,[-2,0,5,10]), # Csus2
 'g':(5,[0,5,8,15]), # Gm7
 'a':(-5,[-1,2,7,11]), # A
 'h':(-5,[0,2,7,12]), # Asus
 'e':(1,[1,5,8,12]), # Eb
 'm':(7,[-2,2,7,10]), # Am
 'l':(-5,[0,3,7,12]), # Dm/A
 't':(0,[0,4,7,14]), # D
}
scale={'_':-7,'v':-5,'w':-4,'0':-2,'#':-1,'1':0,'2':2,'3':3,'+':4,'4':5,'5':7,'6':8,'7':10,'8':12,'9':14,'a':15,'b':17,'c':19,'r':1}

# Notated in eighths with ties and rests.
tide=[
 ('nbfcd bgh'.replace(' ',''),"""
 v--1-2-3 ---21-v- 0-31---- ..02--.. v--1-2-3 ---5-6-- 4-3-210- v----...
 """),
 ('nbfcd bga'.replace(' ',''),"""
 5--8-9-a ---98-5- 7-a8---- ..79--.. 5--8-9-a ---5-6-- 4-3-210- #-....2-
 """),
 ('gdbfe bsa'.replace(' ',''),"""
 4-146--5 --3-1... 3-035--4 --310-.. r-4-6-8- ---5-3-- 4-27--5- 2-#--.0#
 """),
 ('nbfsdbsh',"""
 5--8-9-a ---98-5- 7-a8---- ..79--.. 5--8-9-a ---5-6-- 4-7-5-2- 1---....
 """)]
home=[
 ('fcsdbfgh',"""
 3--5-7-8 ---7-2-- 4-20---- ..13-5-- 6--5-3-1 ---3-0-- 1-4-6-8- 5--...12
 """),
 ('bfsdgbsh',"""
 3--5-6-8 ----a-9- 7-4-9-7- 8--.5--. 4-146--5 --3-1--. 0-2-4-7- 5--.2--.
 """),
 ('nbfsdbst',"""
 v--1-2-3 ---21-v- 0-31---- ..02--.. 5--8-9-a ---5-6-- 4-7-5-2- +--1-...
 """)]
win=[('bfst',"""3-5-8--a ---97--- 4-5-7-9- 8-------""")]
loss=[('dbgh',"""5--3-2-1 -----v-- 4--3-210 v-------""")]
# First combat suite. Backbeat doubles over the central break.
breach=[
 ('ddsbddsh',"""
 1-.1.v01 --..3-2- 0--.0v01 ---35--- 1-.1.v01 --..3-2- 0-7---4- 2-1-.v0-
 """),
 ('nbfcdbgh',"""
 5--8-9-a ---98-5- 7-a8--35 -.79--7- 8--5-3-1 ---356-- 4-8--a-9 --5--.02
 """),
 ('ddecddba',"""
 1.v.1-31 -13-125- 6--4-1-r ---0420- 1.v.1-31 -13-125- 6-8-5-3- 2.#--.v#
 """),
 ('gdbfgesa',"""
 4-146--5 --3-1... 3-035--4 --310-.. 4-146--5 --4-r... 2-47--5- 2-#--.v#
 """),
 ('nbfcdbgh',"""
 5--8-9-a ---98-5- 7-a8--35 -.79--7- 8--5-3-1 ---356-- 4-8--a-9 --5--.02
 """),
 ('bfcdgbsa',"""
 a-8-5-6- ---53-5- 7-4-2-7- 8--9a8-- 6-8--a-8 ---356-- 7-9-7-4- 2---.v0#
 """)]
wake=[
 ('denegebh',"""
 1.5.1-35 6-4-r--. 15-31-35 6-8-64r- 4.8.4-56 4-r-8--- 6-5-3-1- 2--.52v-
 """),
 ('gbdsfbgh',"""
 4--8--4- 5-6-8-a- 5---3-12 -.02-4-- 3--5--3- 6-8-5-6- 4-1-4-6- 5---.12-
 """),
 ('gedegebh',"""
 4-6-8-ab --86-4-- 5-3-1-35 6-4-r--. 4-6-8-ab --86-4-- 5-3-1-35 2---.1v-
 """),
 ('nbfcdbga',"""
 5--8-9-a ---98-5- 7-a8---- ..79--.. 5--8-9-a ---5-6-- 4-3-210- #-....2-
 """),
 ('gbdsfbgh',"""
 4--8--4- 5-6-8-a- 5---3-12 -.02-4-- 3--5--3- 6-8-5-6- 4-1-4-6- 5---.12-
 """),
 ('gedegeba',"""
 4-6-8-ab --86-4-- 5-3-1-35 6-4-r--. 4-6-8-ab --86-4-- 5-3-1-35 2-#-.v0#
 """)]
bell=[
 ('nmbgndes',"""
 v--1-.v- ---02--- 3--51--- ..41w--- v--1-.v- --.13-5- 6--4-r-- 0--2--..
 """),
 ('gmbeghsa',"""
 4--.1-46 --5-2-0- 1--.3-56 --4r---- 4--.1-46 ---52--- 0-.2-407 5-#---.v
 """),
 ('nmbgndes',"""
 5--8-.5- ---79--- a--58--- ..b86--- 5--8-.5- --.8a-5- 6--4-r-- 0--2--..
 """),
 ('gbdebgsh',"""
 4-146--5 ---31--- v--1-2-3 ---r-46- 8--a-865 4--1-w-- 0---2-70 1--...v-
 """)]
gate=[
 ('dedbdgsa',"""
 1--1.v31 r-4-r.v- 1--1.v31 6-5.3-v- 1.v.31-5 --.4-16- 7-42-0-2 #-#-.v0#
 """),
 ('dgebdgeb',"""
 5--835-1 4--846-4 6--846-r 3--835-1 5--835-1 4--846-4 6--846-r 3--5-6-8
 """),
 ('nbfcdbga',"""
 5--8-9-a ---98-5- 7-a8---- ..79--.. 5--8-9-a ---5-6-- 4-3-210- #-....2-
 """),
 ('dbgsdbga',"""
 1--..v0- ---..31- 4--..146 --.720-- 1--..v0- --..1356 8--.864- 2-#-.v0#
 """),
 ('dedbdgsa',"""
 8--8.5a8 6-4-r.5- 8--8.5a8 6-5.3-v- 8.5.a8-5 --.4-16- 7-42-0-2 #-#-.v0#
 """),
 ('nbfsdbga',"""
 5--8-9-a ---98-5- 7-a8--35 7-9-b-97 8--8-9-a ---c-a-8 6-4-6-8- 5-2-#-.v
 """)]

# Lantern Line. Five high notes on the return trip, one for each relay.
lantern=[
 ('ngbsfcbh', '1--5---- ..4-2--- 3--1---. 0--.2--- 3--578-- 7--52--- 3-1----- ..02----'),
 ('bfcsngba', '3-5-8--- .97-5--- 7--5---2 0--.2-0- 1--5-78- 9-84---- 3---1--- v--.#---'),
 ('nmbgdsba', '5---2--- 0--.5--- 3--1-5-- 4----.20 1--.3--- ..2--0-- w---1--- #-......'),
 ('bfcsgbhh', '1-3-5-78 ---5---- 7---5--- 2-----0- 4--32--- 3--1---- v--.02-- 1-------')]

def make(name,theme,bpm,trans=0):
    dt=15/bpm
    bars=sum(len(s[0]) for s in theme)
    battle=name in ('breach','undertow','lock-nine','bell-diver')
    end=name in ('clear','stranded')
    bar=0
    def bus():
        return np.zeros((sec(dt*16*bars+(2.9 if end else 0)),2),dtype='f4')
    rhythm=bus()
    kit=bus()
    pads=bus()
    melody=bus()
    keys=bus()
    growl=bus()
    extra=bus()
    side=np.ones(len(kit),dtype='f4')
    def put(dst,x,offset,amt,position=0,loose=0):
        at=sec((bar*16+offset)*dt + R.uniform(0,loose))
        add(dst, (pan(x,position) if x.ndim==1 else x)*amt, at)
    def drumbeat(dst,kind,off,level,p=0,rate=1):
        x=drum(kind)
        if kind not in ("wash","kick"): rate*=R.uniform(.974,1.026)
        level*=R.uniform(.954,1.034)
        if rate!=1:x=np.interp(np.arange(0,len(x),rate),np.arange(len(x)),x)
        put(dst,x,off,level,p,.001 if kind=='kick' else .009)
        if kind=='kick' and dst is kit:
            t=time(.27)
            add(side,-.39*ds(t,.093)*att(t,.004),sec((bar*16+off)*dt))
    for section,(changes,notes) in enumerate(theme):
        assert len(changes)==len(notes.split())
        for i,(symbol,part) in enumerate(zip(changes,notes.split())):
            assert len(part)==8,part
            root,noteset=voicings[symbol]
            low=root+38+trans
            mids=[n+50+trans for n in noteset]
            lift=section in (1,4,5)
            last=bar==bars-1
            for j,n in enumerate(mids):
                put(pads,pad(n,dt*15.9+(.45 if last and end else 0)),0,.083 if battle else .127,loose=.074)
            if name=='lantern-line':
                put(rhythm,bass(low,dt*15.9),0,.36)
                for j,n in enumerate(part):
                    if n in '.-':continue
                    put(melody,buoy(62+scale[n]+trans,dt*9),2*j,.36,.19)
                    if lift: put(melody,lead(50+scale[n]+trans,dt*4,'reed'),2*j,.22,-.23)
                for j,k in enumerate([0,2,3,1,3,2]):
                    put(keys,chime(mids[k]+12,dt*2),j*8/3,.117 if j%3 else .175,.6*sin(j*1.34))
                if section in (1,3):
                    for j in [0,6,10]: drumbeat(kit,'kick',j,.48 if not j else .3)
                    drumbeat(kit,'anvil',8,.17,-.4,.81)
                if i==7: drumbeat(kit,'wash',16-1.7/dt,.11,.32)
                bar+=1
                continue
            if name in ('bell-diver','lock-nine'):
                gate=name=='lock-nine'
                openbar=i%4==0
                down=section in (0,3) and not gate or section==3
                for j,n in enumerate(part):
                    if n in '.-':continue
                    length=1
                    while j+length<len(part) and part[j+length]=='-':length+=1
                    note=62+scale[n]+trans
                    dur=(2*length-.28)*dt
                    if gate:
                        put(melody,lead(note,dur,'horn'),j*2,.42,.12,.007)
                        if length>1 or section==5:put(melody,lead(note-12,dur,'reed'),j*2,.25,-.28,.019)
                    else:
                        if j==0 or length>1:put(melody,buoy(note-12 if note>69 else note,dt*length*2+1.02),j*2,.40,.18)
                        put(melody,lead(note,dur,'reed'),j*2,.23,-.22,.033)
                if openbar or section==5 or i==7:
                    put(pads,hornline(low+12,dt*(11 if down else 7)),0,.44 if gate else .33)
                    put(pads,hornline(low+19,dt*(12 if down else 8)),0,.22 if gate else .17)
                if openbar or gate and section==5:
                    put(keys,buoy(mids[0],2.11),0,.51 if gate else .4,.35)
                    put(keys,buoy(mids[2]+12,1.61),.036,.26,-.41)
                if not gate:
                    for j,k in enumerate([0,2,3,2,1,2]):
                        put(keys,chime(mids[k]+12,dt*1.84),j*8/3,.22 if j%3==0 else .141,.54*sin(j*1.6),.013)
                    for j,k in enumerate([0,7,12,7]):
                        put(rhythm,bass(low+k,dt*(5 if j==0 else 2.34)),[0,6,8,13][j],.47 if j==0 else .31)
                    if section!=0 or i>3:
                        for j in range(6):
                            drumbeat(kit,'hat',j*8/3,.115 if j%3 else .081,-.43,.81)
                    for j in ([0,6] if i%2==0 else [0,5.333,10.666]):
                        drumbeat(kit,'kick',j,.87 if j==0 else .68)
                    drumbeat(kit,'anvil',8,.35,.17,.76)
                    if not down:
                        drumbeat(kit,'snare',8,.41,-.03,.83)
                        drumbeat(kit,'chain',8.12,.21,.22,.91)
                    for k,j in enumerate([0,8/3,16/3,8,32/3,40/3]):
                        drumbeat(extra,'tom',j,.45 if k%3 else .63,.39*sin(k*1.1),.92 if k%3 else .79)
                        drumbeat(extra,'chain',j,.19,-.37,1.14)
                        if k%3==0:put(extra,guitar(low+12,round(dt*6,3),False),j,.31)
                        if k%3==1:drumbeat(extra,'kick',j,.62)
                        if k%3==2:drumbeat(extra,'open',j,.16,.41)
                    if i%4==3:
                        for j in range(3):drumbeat(kit,'tom',12+j*4/3,.41,j*.28-.28,1.34-.24*j)
                else:
                    riff=[0,2,4,7,9,11,12,14] if i%2==0 else [0,2,4,7,8,10,12,13,14]
                    if section in (2,5):riff=[0,3,6,8,10,12,14]
                    if down: riff=[0,7,10]
                    for k,j in enumerate(riff):
                        note=low+(7 if j in (7,13) else 12 if j==11 else 0)
                        d=dt*((riff+[16])[k+1]-j)*.94
                        put(rhythm,bass(note,d),j,.48 if j==0 else .38)
                        if not down or i>3:
                            put(growl,guitar(low+12,round(d,3),j not in [0,4,8,12]),j,.62 if j in [0,4,8,12] else .46,loose=.008)
                        if j in (0,7,9,10,14):drumbeat(kit,'kick',j,1.08 if j==0 else .74)
                        elif j not in (4,12):drumbeat(extra,'kick',j,.75)
                    for j in ([8] if down else [4,12]):
                        drumbeat(kit,'snare',j,.51,.03,.93)
                        drumbeat(kit,'anvil',j,.33,-.26,.91)
                    for j in range(0,16,2):
                        drumbeat(kit,'hat',j,.111 if j%4 else .062,.43,.88)
                        if not j%4:drumbeat(extra,'open',j,.13,.37)
                    for j in [0,2,4,7,9,11,14]:
                        drumbeat(extra,'tom',j,.52 if j%4 else .63,cos(j)*.39,1.42 if j in (2,7,11) else .83)
                        drumbeat(extra,'chain',j,.22,-.32,1.29 if j%2 else .92)
                    for j in [0,8]:
                        put(extra,guitar(low+12,round(dt*7.5,3),False),j,.47)
                    if i%4==3:
                        for k,j in enumerate([10,12,13,14,15]):
                            drumbeat(kit,'tom',j,.46,k*.2-.4,1.48-.17*k)
                            drumbeat(extra,'snare',j,.35,.24,.91)
                if openbar:
                    drumbeat(kit,'crash',0,.23 if gate else .15,.26,.83)
                    drumbeat(extra,'crash',0,.24,-.38,1.15)
                if i==7:drumbeat(kit,'wash',16-1.8/dt,.092,.18)
                bar+=1
                continue

            for j,n in enumerate(part):
                if n in '.-':continue
                length=1
                while j+length<len(part) and part[j+length]=='-':length+=1
                note=62+scale[n]+trans
                dur=(2*length-.23)*dt
                if battle:
                    put(melody,lead(note,dur,'horn' if lift else 'reed'),j*2,.40 if lift else .33,.11,.009)
                    if lift and (j==0 or length>1):
                        put(melody,lead(note-12,dur*.86,'reed'),j*2,.20,-.28,.014)
                else:
                    put(melody,chime(note,dur),j*2,.34,-.17,.006)
                    put(melody,lead(note,dur,'horn' if section==1 or name=='clear' else 'reed'),j*2,.18 if section==0 and not end else .24,.1,.022)
                    if name=='clear' or (name=='long-tide' and section==3):
                        put(melody,lead(note-12,dur*.96,'horn'),j*2,.163,.20,.019)
            if not end or not last:
                arrangement=[0,2,3,1,2,0,3,2] if section%2==0 else [3,0,1,2,3,2,0,2]
                for j,idx in enumerate(arrangement):
                    if (j in (1,3,6) or (i%2 and j==0)) and (not battle or section==3):continue
                    note=mids[idx]+(12 if name!='undertow' or section%2 else 0)
                    put(keys,chime(note,dt*1.83),j*2,.159 if j%4==0 else .112,math.sin(j*1.7)*.6,.014)
            if not battle:
                silent=(name=='stranded' or (name=='homecoming' and section==2) or (name=='long-tide' and (bar<4 or section==2 and i<4)))
                half=(section==0 and not end)
                put(rhythm,bass(low,dt*(15.85 if silent or last and end else 8)),0,.42)
                if not silent and not (last and end):
                    for j,n,d in [(8,low,3.7),(12,low+7,1.7),(14,low+12,1.52)]:put(rhythm,bass(n,d*dt),j,.29)
                if not silent:
                    if i==0 or last and end:
                        drumbeat(kit,'crash',0,.18,-.34)
                        drumbeat(kit,'anvil',0,.24,.3,.92)
                    if last and end:drumbeat(kit,'kick',0,.74)
                    else:
                        for j in ([0,6] if half else [0,6,8,14] if i%2 else [0,6,10]):
                            drumbeat(kit,'kick',j,.69 if j==0 else .52)
                        for j in ([8] if half else [4,12]):
                            drumbeat(kit,'snare',j,.225 if half else .327,0,.916)
                            drumbeat(kit,'chain',j+.09,.16,.53,.92)
                        for j in range(0,16,2):
                            drumbeat(kit,'hat',j,.11 if j%4 else .066,-.37,.87)
                        if i%4==3:
                            for j in [10,13,14,15]:drumbeat(kit,'tom',j,.32,.15*(13-j),1.4-(j-10)*.11)
                if i==7 and not end:drumbeat(kit,'wash',16-1.8/dt,.092,.37)
                if i==0 and silent:drumbeat(kit,'anvil',0,.22,-.28,.75)
                if i in (3,7) and name=='long-tide' and section in (0,2):
                    for j in [8,10,11,13]:
                        put(keys,chime(81 if j in (8,13) else 86,.11),j,.078,.63)
            else:
                bridge=section==3 and i<4
                riff1=[0,3,6,8,11,14] if name=='breach' else [0,2,3,6,9,12,14]
                riff2=[0,3,5,6,8,10,14] if name=='breach' else [0,3,6,8,10,11,14]
                riff=[0,6,10] if bridge else riff1 if i%2==0 else riff2
                for k,j in enumerate(riff):
                    n=low+(7 if j==11 and i%2 or j==14 and i%4==3 else 12 if j==6 and i%2==0 else 0)
                    d=dt*((riff+[16])[k+1]-j)*.96
                    put(rhythm,bass(n,d),j,.47 if j in (0,8) else .38)
                    if j==0 or j in (6,10) and not bridge:
                        drumbeat(kit,'kick',j,1.02 if j==0 else .79)
                    elif j not in (3,11):
                        drumbeat(extra,'kick',j,.61)
                    if not bridge and (lift and j in (0,8,6,10,14) or not lift):
                        put(growl,guitar(low+12,round(d,3),j not in (0,8)),j,.57 if j in (0,8) else .39,loose=.011)
                drumbeat(kit,'anvil',0,.27 if i%2==0 else .11,-.22,.83 if i%2==0 else 1.13)
                if i in (0,4):
                    drumbeat(kit,'crash',0,.214,.31 if i else -.27)
                    drumbeat(extra,'crash',0,.24,-.46,.83)
                if not bridge:
                    for j in [4,12]:
                        drumbeat(kit,'snare',j,.423,.027,.96)
                        drumbeat(extra,'chain',j,.32,-.28,.83)
                    for j in range(0,16,2):
                        drumbeat(kit,'hat',j,.088 if j%4==0 else .113,.36,.95)
                    if i%2==1:drumbeat(kit,'open',14,.095,-.42)
                else:drumbeat(kit,'snare',8,.29)
                for j in [0,3,6,8,11,14]:
                    drumbeat(extra,'tom',j,.55 if j%8==0 else .37,.48*math.sin(j*1.3),1.18 if j%8 else .85)
                    drumbeat(extra,'chain',j,.19 if j%8==0 else .14,.6,1.06)
                for j in [2,6,10,14]:
                    drumbeat(extra,'open',j,.108,-.44,1.2)
                if i%4==3:
                    for j in ([10,12,13,14,15] if i==7 else [11,13,14]):
                        drumbeat(kit,'tom',j,.39,(13-j)*.17,1.4-(j-10)*.11)
                        if j<14:drumbeat(extra,'snare',j,.32)
                if i==7:drumbeat(kit,'wash',16-1.8/dt,.12,-.22)
                if lift:
                    put(extra,guitar(low+12,round(dt*5.6,3),False),0,.55)
                    put(extra,guitar(low+12,round(dt*5.6,3),False),8,.52)
            bar+=1
    for x in [rhythm,kit,pads,melody,keys,growl,extra]:
        print(round(rms(x),1),end=' ')
    print()
    y=room(kit,1.21,5200,.24,not end)+rhythm
    del rhythm,kit
    y+=(room(pads,3.3,4900,.49,not end)+room(growl,.74,5100,.24,not end))*side[:,None]
    del pads,growl
    y+=room(echo(melody,dt*3,.43,not end)+echo(keys,dt*3,.47,not end),2.84,5600,.43,not end)
    y=master(y,-16.4 if battle else -16.75)
    if battle:
        extra=master(room(extra,1.1,5400,.27),-20)
        show('bed',y)
        show('drive',extra)
        show('full',y+extra)
        y=np.concatenate((y,extra))
    save(name,y,'112k' if battle else '128k')
table={'lock-nine':(gate,140,3),'bell-diver':(bell,96,-2),'long-tide':(tide,88),'homecoming':(home,90),'clear':(win,100),'stranded':(loss,78),'breach':(breach,120),'undertow':(wake,132,2)}
table['lantern-line']=(lantern,82,5)
for n in sys.argv[1:]:make(n,*table[n])

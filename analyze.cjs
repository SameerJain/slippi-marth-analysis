// node analyze.cjs manifest.tsv > events.ndjson
const fs = require('node:fs')
const {gunzipSync} = require('node:zlib')
const assert = require('node:assert/strict')
const attacks = {44:'jab',45:'jab2',50:'dash',56:'utilt',57:'dtilt',60:'fsmash',63:'usmash',64:'dsmash',
  65:'nair',66:'fair',67:'bair',68:'uair',69:'dair',212:'grab',214:'rungrab'}
const techs = {183:'miss',191:'miss',199:'place',200:'forward',201:'back'}
const ledge = {29:'drop',254:'stand',255:'stand',256:'attack',257:'attack',258:'roll',259:'roll',260:'jump',261:'jump',262:'jump',263:'jump'}
const shield = a=>a>=178 && a<=182
const dead = a=>a<=10
const abs = Math.abs
const used = new Set()
for (const line of fs.readFileSync(process.argv[2],'utf8').trim().split(/\r?\n/)) {
  const [path,status,character,opp,mu,stage,id] = line.split('\t')
  if(!id||character!=='Marth'||used.has(id)) continue
  used.add(id)
  const {meta:[sid,port,date,placement],actions,opens,rows:[m,o]} = JSON.parse(gunzipSync(fs.readFileSync('frames/'+id+'.gz')))
  const file = require('node:path').basename(path)
  const N=m.length
  const edge={2:63.35,3:87.75,8:56,28:77.27,31:68.4,32:85.56}[sid]
  const win=placement===0
  assert.equal(N,o.length)
  if(status==='stock'){
    assert([0,1].includes(placement))
    assert.equal((win?o:m).at(-1)[4],0,file)
  }
  // Array index 0 is Slippi frame -39. Keep raw replay frame numbers on disk.
  const emit=(type,f,data)=>{
    for(const key of ['end','hit','taken','up','jump','sideb','last','open']){
      if(data[key]>=0)data[key]-=39
      else if(data[key]===-1)data[key]=null
    }
    console.log(JSON.stringify({file,id,type,f:f-39,...data}))
  }
  const context=f=>({pct:m[f][3],opct:o[f][3],lead:m[f][4]-o[f][4],stock:m[f][4],
    gap:abs(m[f][1]-o[f][1]),x:m[f][1],ox:o[f][1],y:m[f][2],oy:o[f][2]})
  const first=(r,f,len,test)=>{
    for(let i=f;i<Math.min(N,f+len);i++) if(test(r[i],i)) return i
    return -1
  }
  const damage=(r,f,len)=>first(r,f,len,(v,i)=>i>0 && v[3]>r[i-1][3]+0.01)
  const exchange=(f,len)=>{
    const hit=damage(o,f,len), taken=damage(m,f,len)
    return {hit,taken,result:hit===taken?(hit<0?'none':'trade'):taken<0||hit>=0&&hit<taken?'deal':'take'}
  }
  const busy = new Uint8Array(N)
  for(const [side,raw,stop,kind,start,kill,hits] of opens){
    const f=raw+39,end=stop==null?null:stop+39
    if(f<0||f>=N) continue
    busy.fill(1,f,(end??N)+1)
    const r=side?o:m
    const grabbed=r[f][0]>=223&&r[f][0]<=232
    const route=hits.map(h=>h[1]).filter(h=>h!=='pummel')
    emit('open',f,{...context(f),side,kind,start,kill,end,grabbed,move:grabbed?'grab':route[0]||'empty',
      route:route.join(' '),dmg:hits.reduce((s,h)=>s+h[2],0),multi:route.length>=2,
      platform:r[f][2]>5&&!r[f][7],prior:r[Math.max(0,f-1)][0]})
    for(const [frame,name,d] of hits){
      const i=frame+39
      const p=r[i], a=(side?m:o)[i]
      let j=i
      while(j+1<N && r[j][9]>0 && j<i+40) j++
      const v=r[j]
      emit('hit',i,{side,move:name,dmg:d,open:f,dist:abs(p[1]-a[1]),height:p[2],ground:!p[7],
        lag:j-i,stickX:v[10],stickY:v[11],shift:abs(p[1]-r[Math.max(i,j-1)][1]),at:p[3]})
    }
  }
  let free=0,corner=0,center=0,closer=0,sh=0
  for(let f=1;f<N;f++){
    const p=m[f],prev=m[f-1],a=p[0],b=prev[0]
    if(!busy[f] && !dead(a)&&!dead(o[f][0])&&abs(p[1])<=edge&&abs(o[f][1])<=edge){
      free++
      corner+=abs(p[1])>=edge*.75
      center+=abs(p[1])<=edge*.33
      closer+=abs(p[1])<abs(o[f][1])
      sh+=shield(a)
    }
    for(const [side,r] of [[0,m],[1,o]]){
      const v=r[f],u=r[f-1]
      if(u[4]>v[4]){
        let i=f-1
        while(i>0&&dead(r[i][0]))i--
        let k=i
        while(k>0&&r[k][4]===u[4]&&r[k][3]<=r[k-1][3]+.01) k--
        emit('death',f,{side,percent:u[3],anim:r[i+1][0],last:k,delay:i-k,final:r[i][0],...context(i)})
      }
      if(v[0]!==u[0]&&techs[v[0]]){
        const e=side?m:o
        emit('tech',f,{side,option:techs[v[0]],...context(f),...exchange(f,60),near:abs(v[1]-e[f][1])<30})
      }
    }
    if(a===b)continue
    if(a>=70&&a<=74 && p[8])emit('lc',f,{move:attacks[a-5],success:p[8]===1,...exchange(f,25)})
    if(b===253) emit('ledge',f,{option:ledge[a]||'other',state:a,...exchange(f,60)})
    if(shield(b)&&!shield(a)){
      let k=f-1
      while(k>0&&shield(m[k-1][0]))k--
      const struck=m.slice(k,f).some(v=>v[0]===181)
      emit('shield',f,{struck,state:a,duration:f-k,...context(f),...exchange(f,45)})
    }
    if(a===20&&p[1]*p[5]>0&&abs(p[1])<edge*.6&&!busy[f]){
      const t=Math.min(N-1,f+30)
      emit('retreat',f,{...context(f),cornered:abs(m[t][1])>edge*.75,...exchange(f,60)})
    }
    if(a===50&&m[f+1]?.[0]===214)continue
    const move=attacks[a]||(a>=51&&a<=55?'ftilt':null)
    if(!move)continue
    const end=first(m,f+1,90,v=>v[0]!==a)
    const until=end<0?Math.min(N,f+91):end
    const grab=a===212||a===214
    const contact=grab?[213,215,216,217,218,219,220,221,222].includes(m[until]?.[0]):damage(o,f,until-f)>=0
    const block=first(o,f,until-f,(v,i)=>v[0]===181&&o[i-1][0]!==181)>=0
    const recent=m.slice(Math.max(0,f-30),f)
    const dd=recent.some(v=>v[0]===20&&v[5]!==p[5])&&recent.some(v=>v[0]===20&&v[5]===p[5])
    emit('attack',f,{...context(f),move,dd,contact,block,free:!busy[f-1],end:until,
      advance:abs(p[1]-o[f][1])<abs(m[Math.max(0,f-12)][1]-o[f][1])-3,
      ...exchange(f,45)})
    if(grab&&contact){
      const t=first(m,until,180,v=>v[0]>=219&&v[0]<=222)
      const release=first(m,until,180,v=>v[0]<212||v[0]>222)
      if(t>=0&&(release<0||t<release)){
        const thrown=first(m,t,60,v=>v[0]!==m[t][0])
        const start=thrown<0?t+30:thrown
        const next=exchange(start,60)
        emit('throw',t,{...context(t),option:['forward','back','up','down'][m[t][0]-219],
          regrab:first(m,start,60,v=>v[0]===216)>=0,...next})
      }
    }
  }
  // One excursion per departure. Require a recent hit and end on landing, death or game end.
  for(const [side,r] of [[0,m],[1,o]]){
    let last=-999
    for(let i=1;i<N;i++){
      if(r[i][3]>r[i-1][3]+.01)last=i
      if(dead(r[i][0]))last=-999
      if(!(abs(r[i][1])>edge+2&&r[i][7])||dead(r[i][0]))continue
      const f=i
      const since=i-last
      let ledges=0,jump=-1,up=-1,sideb=-1
      while(i<N&&!dead(r[i][0])&&(r[i][7]||abs(r[i][1])>edge+1||r[i][0]>=252&&r[i][0]<=263)){
        const a=r[i][0]
        if(a===252&&r[i-1][0]!==252)ledges++
        if((a===27||a===28)&&jump<0)jump=i
        if(a>=349&&a<=366&&sideb<0)sideb=i
        if((a===367||a===368)&&up<0)up=i
        i++
      }
      if(since<=90&&i<N)emit('edge',f,{side,...context(f),end:i,kill:dead(r[i][0]),ledges,jump,up,sideb,
        tagged:damage(r,f+1,i-f-1)>=0,
        jumps:r[f][6],since,returnState:r[i][0]})
      last=-999
    }
  }
  emit('game',39,{opp,mu,stage,port,date,win,status,N,free,corner,center,closer,sh,
    wd:actions.wavedashCount,wl:actions.wavelandCount,dd:actions.dashDanceCount,
    grabs:actions.grabCount.success,fail:actions.grabCount.fail,roll:actions.rollCount,spot:actions.spotDodgeCount,
    good:actions.lCancelCount.success,bad:actions.lCancelCount.fail,miss:actions.groundTechCount.fail})
}

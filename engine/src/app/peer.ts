// SPDX-License-Identifier: MIT
// One manually signalled, reliable, ordered data channel. Nothing starts on import.
type Status='opening'|'open'|'closed'|'failed'
type Host=[foundation:string,priority:number,address:string,port:number]
type Ticket={room:string;mid:string;ufrag:string;pwd:string;fp:string;setup:string;port:number;hosts:Host[]}
type Session={
  pc:RTCPeerConnection;room:string;host:boolean;ready:boolean;open:boolean;accepting:boolean
  channel?:RTCDataChannel;timer?:number;loss?:number;cancel?:()=>void
}
const label='wushan.pair.1',limit=32*1024,backlog=4*limit,handshake=180000
const encoder=new TextEncoder()
const invalid=()=>Error('pair-invalid-code')
const token=(s:unknown,re:RegExp)=>typeof s==='string'&&re.test(s)
const integer=(n:number,min:number,max:number)=>Number.isInteger(n)&&n>=min&&n<=max

// Only allow host candidates on a private/link-local network or mDNS.
// Never forward an untrusted SDP, URL, media section, or relay address.
function local(address:string){
  if(typeof address!=='string'||address.length>70)return false
  if(/^[a-z0-9][a-z0-9-]{0,62}\.local\.?$/i.test(address))return true
  if(/^f(?:[cd][0-9a-f]{2}|e[89ab][0-9a-f]):[a-f0-9:]+$/i.test(address)){
    try{new URL('http://['+address+']/');return true}catch{return false}
  }
  const octets=address.split('.')
  if(octets.length!==4||octets.some(x=>!/^(0|[1-9]\d{0,2})$/.test(x)||+x>255))return false
  const [a,b]=octets.map(Number)
  return a===10||a===172&&b>=16&&b<=31||a===192&&b===168||a===169&&b===254
}
function host(h:Host){
  return Array.isArray(h)&&h.length===4&&token(h[0],/^[a-zA-Z0-9+/]{1,32}$/)&&
    integer(h[1],1,0x7fffffff)&&local(h[2])&&integer(h[3],1024,65535)
}
function valid(t:Ticket,answer:boolean){
  return !!t&&token(t.room,/^[0-9a-f]{32}$/)&&token(t.mid,/^[a-zA-Z0-9_-]{1,32}$/)&&
    token(t.ufrag,/^[a-zA-Z0-9+/]{4,256}$/)&&token(t.pwd,/^[a-zA-Z0-9+/]{22,256}$/)&&
    token(t.fp,/^(?:[0-9a-f]{2}:){31}[0-9a-f]{2}$/i)&&integer(t.port,1,65535)&&
    (answer?t.setup==='active'||t.setup==='passive':t.setup==='actpass')&&
    Array.isArray(t.hosts)&&integer(t.hosts.length,1,16)&&t.hosts.every(host)
}
const prefix=(answer:boolean)=>answer?'WS1-A-':'WS1-I-'
function pack(sdp:string,room:string,answer:boolean){
  const lines=sdp.split(/\r?\n/)
  const field=(p:string)=>lines.find(l=>l.startsWith(p))?.slice(p.length)??''
  const hosts:Host[]=[]
  for(const line of lines){
    const m=/^a=candidate:(\S+) 1 udp (\d+) (\S+) (\d+) typ host(?: |$)/i.exec(line)
    if(!m)continue
    const h:Host=[m[1],+m[2],m[3],+m[4]]
    if(host(h))hosts.push(h)
    if(hosts.length===16)break
  }
  if(!hosts.length)throw Error('pair-no-local-address')
  const t={room,mid:field('a=mid:'),ufrag:field('a=ice-ufrag:'),pwd:field('a=ice-pwd:'),
    fp:field('a=fingerprint:sha-256 '),setup:field('a=setup:'),port:+field('a=sctp-port:'),hosts}
  if(!valid(t,answer))throw Error('pair-unsupported-sdp')
  return prefix(answer)+btoa(JSON.stringify(t)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}
function unpack(code:string,answer:boolean){
  if(typeof code!=='string'||code.length>8192)throw invalid()
  const body=code.replace(/\s/g,'')
  if(!body.startsWith(prefix(answer))||!/^[a-zA-Z0-9_-]+$/.test(body))throw invalid()
  let t:Ticket
  try{t=JSON.parse(atob(body.slice(6).replaceAll('-','+').replaceAll('_','/')))}catch{throw invalid()}
  if(!valid(t,answer))throw invalid()
  const sdp=['v=0','o=- 0 0 IN IP4 127.0.0.1','s=-','t=0 0','a=group:BUNDLE '+t.mid,
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 0.0.0.0',
    'a=mid:'+t.mid,'a=ice-ufrag:'+t.ufrag,'a=ice-pwd:'+t.pwd,
    'a=fingerprint:sha-256 '+t.fp,'a=setup:'+t.setup,'a=sctp-port:'+t.port,'a=max-message-size:'+limit,
    ...t.hosts.map(([f,p,a,n])=>'a=candidate:'+f+' 1 udp '+p+' '+a+' '+n+' typ host'),
    'a=end-of-candidates',''].join('\r\n')
  return {room:t.room,sdp}
}

// A closed browser connection need not settle its outstanding offer promise.
// There is one operation in flight per session, including candidate gathering.
async function pending<T>(s:Session,work:Promise<T>):Promise<T>{
  try{
    return await new Promise<T>((resolve,reject)=>{
      s.cancel=()=>reject(Error('pair-closed'))
      work.then(resolve,reject)
      if(s.pc.signalingState==='closed')s.cancel()
    })
  }finally{s.cancel=undefined}
}

// Wait for the browser's host addresses so a second round of candidates
// never needs to be exchanged. A replacement or close cancels the wait.
function gather(s:Session){
  if(s.pc.iceGatheringState==='complete')return
  return new Promise<void>((resolve,reject)=>{
    const finish=(error?:Error)=>{
      clearTimeout(timer)
      s.pc.onicegatheringstatechange=null
      s.cancel=undefined
      if(error)reject(error)
      else resolve()
    }
    const timer=window.setTimeout(()=>finish(Error('pair-gather-timeout')),8000)
    s.cancel=()=>finish(Error('pair-closed'))
    s.pc.onicegatheringstatechange=()=>{if(s.pc.iceGatheringState==='complete')finish()}
  })
}
function finite(_key:string,value:unknown){
  if(typeof value==='number'&&!Number.isFinite(value))throw Error('pair-nonfinite')
  return value
}

export class PairLink{
  private current?:Session
  constructor(private onMessage:(message:unknown)=>void,private onStatus:(state:Status)=>void){}
  private end(s:Session,status:'closed'|'failed'){
    if(this.current!==s)return
    this.current=undefined
    clearTimeout(s.timer);clearTimeout(s.loss);s.cancel?.()
    // Give SCTP a chance to deliver the stream reset. Immediately dropping
    // the transport can leave a remote player waiting on ICE's loss timer.
    const ch=s.channel
    if(status==='closed'&&ch?.readyState==='open'){
      const fallback=window.setTimeout(()=>s.pc.close(),1200)
      ch.onclose=()=>{clearTimeout(fallback);s.pc.close()}
      ch.close()
    }else{s.channel?.close();s.pc.close()}
    this.onStatus(status)
  }
  close(){if(this.current)this.end(this.current,'closed')}
  private attach(s:Session,ch:RTCDataChannel){
    if(this.current!==s||s.channel||ch.label!==label||!ch.ordered||ch.maxRetransmits!=null||ch.maxPacketLifeTime!=null){
      ch.close();return
    }
    s.channel=ch
    const open=()=>{
      if(this.current!==s||s.open)return
      clearTimeout(s.timer)
      s.open=true
      this.onStatus('open')
    }
    ch.onopen=open
    ch.onclose=()=>this.end(s,'closed')
    ch.onerror=()=>this.end(s,'failed')
    ch.onmessage=({data})=>{
      if(this.current!==s||!s.open||ch.readyState!=='open'||typeof data!=='string'||
         data.length>limit||encoder.encode(data).length>limit)return
      let value:unknown
      try{value=JSON.parse(data,finite)}catch{return}
      this.onMessage(value)
    }
    if(ch.readyState==='open')open()
  }
  private start(room:string,host:boolean){
    this.close()
    let pc:RTCPeerConnection
    try{pc=new RTCPeerConnection({iceServers:[]})}catch{
      this.onStatus('failed');throw Error('pair-unavailable')
    }
    const s:Session={pc,room,host,ready:false,open:false,accepting:false}
    this.current=s
    s.timer=window.setTimeout(()=>this.end(s,'failed'),handshake)
    pc.onconnectionstatechange=()=>{
      if(this.current!==s)return
      if(pc.connectionState==='failed'||pc.connectionState==='closed')return this.end(s,pc.connectionState)
      if(pc.connectionState==='disconnected'){
        s.loss??=window.setTimeout(()=>this.end(s,'failed'),10000)
      }else{clearTimeout(s.loss);s.loss=undefined}
    }
    pc.ondatachannel=e=>this.attach(s,e.channel)
    this.onStatus('opening')
    return s
  }
  private check(s:Session){if(this.current!==s)throw Error('pair-closed')}
  private async create(room:string,remote?:string){
    const s=this.start(room,!remote),pc=s.pc
    try{
      this.check(s)
      if(remote)await pending(s,pc.setRemoteDescription({type:'offer',sdp:remote}))
      else this.attach(s,pc.createDataChannel(label,{ordered:true}))
      const local=await pending(s,remote?pc.createAnswer():pc.createOffer())
      await pending(s,pc.setLocalDescription(local))
      this.check(s)
      await gather(s)
      this.check(s)
      const code=pack(pc.localDescription!.sdp,room,!!remote)
      s.ready=true
      return code
    }catch(e){
      this.check(s)
      this.end(s,'failed')
      throw e
    }
  }
  async invite():Promise<string>{
    const room=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
    return this.create(room)
  }
  async answer(offer:string):Promise<string>{
    const {room,sdp}=unpack(offer,false)
    if(room===this.current?.room)throw Error('pair-same-room')
    return this.create(room,sdp)
  }
  async accept(reply:string):Promise<void>{
    const {room,sdp}=unpack(reply,true),s=this.current
    if(!s?.host||!s.ready||s.room!==room||s.open||s.accepting||s.pc.signalingState!=='have-local-offer')
      throw Error('pair-unmatched-reply')
    s.accepting=true
    try{
      await pending(s,s.pc.setRemoteDescription({type:'answer',sdp}))
      this.check(s)
    }finally{s.accepting=false}
  }
  send(data:unknown):boolean{
    const s=this.current,ch=s?.channel
    if(!s?.open||s.pc.connectionState!=='connected'||ch?.readyState!=='open'||ch.bufferedAmount>=backlog)return false
    try{
      const json=JSON.stringify(data,finite)
      if(!json||json.length>limit)return false
      const bytes=encoder.encode(json).length
      if(bytes>limit||ch.bufferedAmount+bytes>backlog||this.current!==s)return false
      ch.send(json)
      return true
    }catch{return false}
  }
}

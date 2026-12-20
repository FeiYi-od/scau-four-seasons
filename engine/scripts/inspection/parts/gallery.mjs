// SPDX-License-Identifier: MIT
// A fail-closed join. A template name, a beam hit or a plausible JPG on
// its own never authorises an object-to-page comparison.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {closeSync,existsSync,mkdirSync,openSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {parseArgs} from 'node:util'

const read=(...parts)=>JSON.parse(readFileSync(join(...parts),'utf8'))
const sha=data=>createHash('sha256').update(data).digest('hex')
const siteNames={hs:'华山宿舍',js:'教三',xy:'西园'}
const safe=/^[a-z][a-z0-9]*-[0-9]+$/
const equal=(a,b,key)=>assert.deepEqual(a,b,key)
const format=(n)=>Number.isSafeInteger(n)&&n>=0
function unique(map,name,value){
  assert(safe.test(name)&&!map.has(name),'Bad or duplicate sample: '+name)
  map.set(name,value)
}
const table=(items,keep=()=>true)=>{
  const map=new Map()
  for(const x of items)if(keep(x))unique(map,x.name,x)
  return map
}
function verifyObject(row,record){
  equal([record.site,record.object,record.template],[row.site,row.best.object,row.master],'Source mismatch: '+row.name)
}
export function verifyCamera(shot,actual){
  const {name,pose:{eye,target,fov}}=shot
  equal(actual.eye,eye,'Eye mismatch: '+name)
  equal(actual.fov,fov,'FOV mismatch: '+name)
  const [x,y,z,w]=actual.q
  const depth=target.map((n,i)=>n-eye[i]),length=Math.hypot(...depth)
  const forward=[-2*(x*z+w*y),-2*(y*z-w*x),2*(x*x+y*y)-1]
  assert(length>0&&Math.abs(Math.hypot(x,y,z,w)-1)<1e-6&&
    forward.every((value,k)=>Math.abs(value-depth[k]/length)<1e-6),'Camera mismatch: '+name)
}
export function checkStanding(view,foot,method){
  const {name,pose:{eye}}=view
  equal(foot.eye,eye,'Standing eye mismatch: '+name)
  equal(foot.foot,[eye[0],eye[1]-method.eyeHeight,eye[2]],'Foot mismatch: '+name)
  const {support,clear}=foot
  if(support)assert(Math.abs(support.delta)<=method.tolerance+1e-6,'Wrong support tolerance: '+name)
  equal(foot.status,support?(clear?'standing':'blocked'):(clear?'unsupported':'both'),'Standing status mismatch: '+name)
}
export function groupViews(groups,views){
  const used=new Set()
  const result=groups.map(group=>{
    const members=[group.name,...group.variants]
    for(const name of members){
      const row=views.get(name)
      assert(row?.site===group.site&&!used.has(name),'Missing, cross-site or repeated member: '+name)
      used.add(name)
    }
    return {id:group.name,site:group.site,members}
  })
  equal(used.size,views.size,'Group membership must cover every visible sample')
  return result
}

// Read dimensions rather than mistaking the 1600x960 measurement pass
// for the display PNG. Keep the unmodified files and fingerprint each one.
function dimensions(data,png){
  if(png){
    equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a','Bad PNG')
    return [data.readUInt32BE(16),data.readUInt32BE(20)]
  }
  assert(data.readUInt16BE(0)===0xffd8,'Bad JPEG')
  for(let i=2;i+8<data.length;){
    assert(data[i]===255,'Invalid JPEG segment')
    const code=data[i+1],size=data.readUInt16BE(i+2)
    if([192,193,194].includes(code))return [data.readUInt16BE(i+7),data.readUInt16BE(i+5)]
    assert(size>1&&code!==218,'JPEG without SOF')
    i+=size+2
  }
  throw Error('Truncated JPEG')
}

function samples(dirs,atlas){
  const paired=new Map(),isolated=new Map()
  for(const dir of dirs){
    const audit=read(dir,'replay/audit.json')
    equal(audit.upstream,atlas.revision,'Different upstream revisions')
    equal(audit.geometry,atlas.geometry,'Different WSP revisions')
    equal(audit.details,{'3':'complete','4':'partial'},'Unknown deletion classes')
    const vis=table(read(dir,'pairs/visibility.json'))
    equal(vis.size,Object.keys(audit.witnesses).length,'Witness count mismatch')
    for(const [name,i] of Object.entries(audit.witnesses)){
      const o=audit.objects[i],v=vis.get(name)
      assert(v&&o,'Missing pair: '+name)
      equal([v.site,v.object,v.original,v.wsp],[o.site,o.object,o.opaque.source,o.wsp],'Render mismatch: '+name)
      const pages=Object.entries(o.pages).map(([key,faces])=>{
        const [level,x,z,chunk]=key.split('/').map(Number)
        const page=atlas.pages[[level,x,z].join('/')]
        assert(page&&format(chunk)&&format(faces),'Unknown WSP page: '+key)
        return {level,x,z,chunk,page,faces}
      })
      equal(pages.reduce((sum,p)=>sum+p.faces,0),o.wsp,'WSP page sum mismatch: '+name)
      const counts={extracted:o.opaque.source,web:o.opaque.web,wsp:o.wsp}
      assert(Object.values(counts).every(format),'Invalid face count: '+name)
      const visibility={width:v.w,height:v.h,counts:v.counts}
      unique(paired,name,{o,v,pages,counts,visibility,path:join(dir,'pairs',name+'.png')})
    }
    const quarantine=join(dir,'replay/quarantine.json')
    if(existsSync(quarantine))for(const q of read(quarantine))unique(isolated,q.name,q)
  }
  // Do not silently prefer another batch's picture over a quarantine.
  for(const name of isolated.keys())assert(!paired.has(name),'Conflicting quarantine: '+name)
  return {paired,isolated}
}

function liveShots(dirs,footing){
  const live=new Map()
  for(const dir of dirs){
    for(const {shot,viewport,first,data} of read(dir,'report.json').result){
      const {name}=shot,frame=data[0]
      assert(first.still&&frame.step===0&&frame.path==='0000.jpg','Unexpected exposure: '+name)
      equal(first.version,footing.version,'Footing and live game versions differ: '+name)
      equal(first.cam,frame.cam,'Live camera changed: '+name)
      verifyCamera(shot,frame.cam)
      for(const {tile} of frame.hits)if(tile){
        const {revision,pages}=footing.atlas
        equal(tile.revision,revision,'Live origin mismatch: '+name)
        equal(tile.page,pages[[tile.level,tile.x,tile.z].join('/')],'Unexpected live page: '+name)
      }
      unique(live,name,{shot,viewport,frame,path:join(dir,name,frame.path)})
    }
  }
  return live
}

function siteSource(site,ranking,options){
  const key=Object.keys(ranking.sha256).filter(k=>k.endsWith('/'+site+'.json')&&!k.startsWith('layouts/'))
  equal(key.length,1,'Ambiguous extraction: '+site)
  const logical=key[0]
  const load=(dir,path)=>{
    if(!dir)return null
    const data=readFileSync(join(dir,site+'.json'))
    equal(sha(data),ranking.sha256[path],'Changed source: '+path)
    return JSON.parse(data)
  }
  return {logical,objects:load(options.source,logical),placement:load(options.layouts,'layouts/'+site+'.json')?.placement}
}

export function assemble(options){
  const ranking=read(options.rank,'ranked.json')
  const ranked=table(ranking.ranked,row=>row.status==='visible')
  const groups=groupViews(read(options.rank,'shortlist.json'),ranked)
  const poses=table(read(options.rank,'poses.json'))
  const footing=read(options.footing),standing=table(footing.rows)
  const {atlas,method}=footing
  equal([footing.schema,atlas.revision,method.route],[1,ranking.upstream,'untested'],'Unexpected standing survey')
  const {paired,isolated}=samples(options.pairs,atlas)
  const live=liveShots(options.live,footing)
  for(const n of [standing.size,poses.size,paired.size+isolated.size,live.size]){
    equal(n,ranked.size,'Every visible camera needs live, geometry or quarantine, and footing evidence')
  }

  const assets=new Map(),sources=new Map(),rows=[]
  function asset(id,path,png,viewport){
    const data=readFileSync(path)
    const [width,height]=dimensions(data,png)
    if(!png)equal([width,height],[viewport.width,viewport.height],'Unexpected live image dimensions: '+id)
    assert(width*viewport.height===(png?2:1)*height*viewport.width,'Mismatched image aspect ratio: '+id)
    const hash=sha(data)
    assets.set(id,{path,hash,png})
    return {width,height,sha256:hash}
  }

  for(const group of groups)for(const name of group.members){
    const r=ranked.get(name),view=poses.get(name),foot=standing.get(name)
    const l=live.get(name),pair=paired.get(name),q=isolated.get(name)
    const {site,master:template,best:{object}}=r
    assert(name===site+'-'+template&&view&&foot&&l&&(q||pair),'Incomplete evidence: '+name)
    equal(r.best.pose,view.pose,'Ranking mismatch: '+name)
    equal(l.shot,view,'Live pose mismatch: '+name)
    checkStanding(view,foot,method)
    verifyObject(r,q??pair.o)
    if(pair)equal(pair.v.pose,view.pose,'Pair pose mismatch: '+name)

    if(!sources.has(site))sources.set(site,siteSource(site,ranking,options))
    const {logical,objects,placement}=sources.get(site)
    const source=objects?.[object]
    if(objects)assert(source&&source[2]===template&&(!pair||source[0]===pair.o.name),'Source object mismatch: '+name)
    // A ranked label may name a first-floor template. The pictured object
    // can be an instance on floor 3. Keep both and never guess the instance.
    const label=source?.[0]??pair?.o.name??r.label
    const origin={table:logical,object,template,objectName:source?.[0]??pair?.o.name??null,
      collection:source?.[1],matrix:source?.[3],placement,
      mesh:logical.replace(/\.json$/,'.npz'),arrays:['p'+template,'c'+template,'k'+template],
      layout:'layouts/'+site+'.json',templateLabel:r.label,instances:r.instances}
    const images={live:asset('live-'+name,l.path,false,l.viewport)}
    let comparison=null
    if(pair){
      images.pair=asset('pair-'+name,pair.path,true,l.viewport)
      comparison={faces:pair.counts,pages:pair.pages,visibility:pair.visibility}
    }
    const {cam,p,tick,hits}=l.frame
    rows.push({id:name,group:group.id,site,siteName:siteNames[site]??site,label,origin,
      view,foot,comparison,quarantine:q??null,images,
      live:{viewport:l.viewport,tick,actor:p,camera:cam,rayHits:hits}})
  }
  const summary={candidates:ranking.ranked.length,groups:groups.length,viewpoints:rows.length,pairs:paired.size,
    quarantined:isolated.size,standing:rows.filter(x=>x.foot.status==='standing').length}
  const provenance={map:footing.map,world:footing.version,contact:atlas.contact,geometry:atlas.geometry,
    upstream:ranking.upstream,sha256:ranking.sha256,method,
    frame:'game metres, right-handed, Y up; eye and target in world space; vertical FOV in degrees',
    scope:'One object, opaque extracted triangles only. Left substitutes this object; right uses WSP. Pixel counts use a separate visibility pass.',
    ray:'Center hits can be foreground. Only comparison.pages are assigned to the source object.',
    standing:'Static clearance and local support at the camera, no path search. The actor is not the camera.',
    quarantine:'Object assignment is unresolved. Never infer losses from live images alone.'}
  const initial=options.initial??(ranked.has('hs-67')?'hs-67':rows[0]?.id)
  assert(ranked.has(initial),'Unknown opening viewpoint')
  return {manifest:{schema:1,initial,provenance,summary,groups,rows},assets}
}

export const safeJSON=value=>JSON.stringify(value).replace(/</g,'\\u003c')
export function generate(options){
  const {manifest,assets}=assemble(options)
  const template=s=>readFileSync(new URL('./gallery.'+s,import.meta.url),'utf8')
  const [start,end]=template('html').split('<!--INLINE-->')
  assert(end&&options.output.endsWith('.html'),'Choose an HTML output')
  mkdirSync(dirname(options.output),{recursive:true})
  const fd=openSync(options.output,'wx')
  try{
    const write=data=>writeFileSync(fd,data)
    write(start.replace('/*STYLE*/',()=>template('css')))
    write('<script id="manifest" type="application/json">'+safeJSON(manifest)+'</script>\n')
    // Inert text nodes: parse just one record on navigation. No external
    // scripts, file fetches, service worker or 300-image preload on startup.
    for(const [id,{path,hash,png}] of assets){
      const data=readFileSync(path)
      equal(sha(data),hash,'Image changed during generation: '+id)
      write('<script id="'+id+'" type="application/octet-stream">data:image/'+(png?'png':'jpeg')+';base64,')
      write(data.toString('base64'))
      write('</script>\n')
    }
    write('<script>'+template('js')+'</script>'+end)
  }finally{closeSync(fd)}
  return manifest.summary
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const single={type:'string'},multi={type:'string',multiple:true}
  const {values}=parseArgs({options:{rank:single,source:single,layouts:single,footing:single,pairs:multi,live:multi,initial:single,output:single}})
  assert(values.rank&&values.footing&&values.pairs&&values.live&&values.output,
    'gallery.mjs --rank rank/ --footing footing.json --pairs batch/ --live live/ [--source source/ --layouts layouts/] --output review.html')
  console.log(generate(values))
}

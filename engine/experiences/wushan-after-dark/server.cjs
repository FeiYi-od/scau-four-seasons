const fs=require('fs'),p=require('path'),http=require('http')
const base=process.argv[2]||p.join(__dirname,'release-04')
const roots=[base,__dirname,process.env.WUSHAN_SITE].filter(Boolean).map(x=>p.resolve(x))
const mime={'.svg':'image/svg+xml','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.glb':'model/gltf-binary','.ogg':'audio/ogg','.webp':'image/webp','.json':'application/json','.png':'image/png','.txt':'text/plain; charset=utf-8'}
const server=http.createServer((req,res)=>{
 let k
 try{k=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1)||'index.html'}catch{res.writeHead(400);return res.end()}
 if(!/^[\w.\-/]+$/.test(k)||k.includes('..')||!(/^(?:assets|campus|archive|arrival|maps|models|motion|licenses)\//.test(k)||/^(?:index\.html|play\.html|engine\.[a-f0-9]{12}\.js|market\.NOTICE\.txt|night\.js|favicon\.svg|site\.webmanifest|(?:night\.)?NOTICE\.txt|credits\.txt)$/.test(k))){res.writeHead(400);return res.end()}
 if((k.startsWith('assets/')&&!/^assets\/(?:(?:theme|breath|rain|horror)\.ogg|ghost-woman-in-white-dress\.glb)$/.test(k))||/\.dat$/i.test(k)){res.writeHead(404);return res.end()}
 let file=roots.map(root=>p.join(root,k)).find(f=>fs.existsSync(f)&&fs.statSync(f).isFile())
 if(!file){res.writeHead(404);return res.end()}
 const stat=fs.statSync(file)
 const version='W/"'+stat.size.toString(16)+'-'+stat.mtimeMs.toString(16)+'"'
 const headers={'Cache-Control':/\.(html|js)$/.test(k)?'no-cache':'public, max-age=7200','ETag':version,'X-Content-Type-Options':'nosniff'}
 if(req.headers['if-none-match']===version){res.writeHead(304,headers);return res.end()}
 res.writeHead(200,{...headers,'Content-Type':mime[p.extname(file)]||'application/octet-stream','Content-Length':stat.size})
 if(req.method==='HEAD')return res.end()
 let stream=fs.createReadStream(file);stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res)
})
server.on('error',err=>{if(err.code==='EADDRINUSE')console.log('Port in use.');else throw err})
server.listen(Number(process.argv[3]||19174),'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port))

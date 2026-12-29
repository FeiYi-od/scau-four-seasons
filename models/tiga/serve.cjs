// Static, local-only demo. Never expose the source tree or the asset staging directory.
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const port = Number(process.env.PORT || 4457)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('无效端口')
const preview = path.join(__dirname, 'preview')
const lab = path.join(__dirname, '试玩候选', 'lab')
const files = new Set(['main.mjs','tiga.glb','target-m1.glb','field-sfx.wav','giant-sfx.wav','three-LICENSE.txt'])
for (const file of [path.join(preview, 'index.html'), ...Array.from(files, name => path.join(lab, name))]) {
  if (!fs.statSync(file, {throwIfNoEntry:false})?.isFile())
    throw Error('缺少 ' + path.relative(__dirname, file) + '，请先构建校园并放入完整试玩包')
}
const mime = {
  '.svg':'image/svg+xml', '.html':'text/html; charset=utf-8', '.js':'text/javascript',
  '.mjs':'text/javascript', '.css':'text/css', '.webp':'image/webp', '.png':'image/png',
  '.jpg':'image/jpeg', '.wasm':'application/wasm', '.json':'application/json', '.gz':'application/gzip',
  '.glb':'model/gltf-binary', '.wav':'audio/wav', '.txt':'text/plain; charset=utf-8'
}
http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end()
  let url
  try {
    url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
  } catch {
    return res.writeHead(400).end()
  }
  if (/[\\:\0]/.test(url)) return res.writeHead(400).end()
  const module = url.startsWith('/lab/')
  const name = module ? url.slice(5) : url === '/' ? 'index.html' : url.slice(1)
  const root = module ? lab : preview
  const file = path.resolve(root, name)
  if (!file.startsWith(root + path.sep) || (module && !files.has(name))) return res.writeHead(404).end()
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) return res.writeHead(404).end()
    res.writeHead(200, {
      'Content-Type':mime[path.extname(file)] || 'application/octet-stream',
      'Content-Length':stat.size, 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff'
    })
    if (req.method === 'HEAD') return res.end()
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res)
  })
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port + '/'))

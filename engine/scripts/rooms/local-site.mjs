// SPDX-License-Identifier: MIT
// node scripts/rooms/local-site.mjs path/to/site path/to/server.mjs
// Ship server.mjs next to site/. Only the builder needs npm dependencies.
import {constants} from 'node:fs'
import {lstat, mkdir, open, readFile, readdir, realpath, writeFile} from 'node:fs/promises'
import {isBuiltin} from 'node:module'
import {dirname, extname, join, resolve} from 'node:path'
import {pipeline} from 'node:stream/promises'
import {fileURLToPath} from 'node:url'

const mime = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.json':'application/json', '.webmanifest':'application/manifest+json', '.xml':'application/xml',
  '.webp':'image/webp', '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.ico':'image/x-icon',
  '.txt':'text/plain; charset=utf-8', '.mp4':'video/mp4', '.bin':'application/octet-stream',
  '.zip':'application/zip', '.gz':'application/gzip', '.wasm':'application/wasm'
}

// Only names in the original build may be served. Unpacking the game next
// to other files, adding local notes, etc. never makes those files public.
async function assets(dir, prefix = '') {
  const names = []
  for (const item of await readdir(dir, {withFileTypes:true})) {
    if (item.name.startsWith('.')) continue
    if (item.isSymbolicLink() || /[\\:]/.test(item.name)) throw Error('Invalid site entry: ' + prefix + item.name)
    if (item.isDirectory()) names.push(...await assets(join(dir, item.name), prefix + item.name + '/'))
    else if (item.isFile() && mime[extname(item.name)]) names.push(prefix + item.name)
  }
  return names
}

async function bundle() {
  const {build} = await import('esbuild')
  if (process.argv.length !== 4) throw Error('Usage: node scripts/rooms/local-site.mjs <site> <server.mjs>')
  const output = resolve(process.argv[3])
  if (!output.endsWith('.mjs') || output === fileURLToPath(import.meta.url)) throw Error('Choose a distinct .mjs output path')
  const names = (await assets(resolve(process.argv[2]))).sort()
  if (!names.includes('play.html')) throw Error('Missing play.html in the game site')
  const root = fileURLToPath(new URL('../../', import.meta.url))
  const {outputFiles, metafile} = await build({
    absWorkingDir:root, entryPoints:['scripts/rooms/local-site.mjs'], platform:'node', target:'node22',
    format:'esm', bundle:true, write:false, metafile:true, minifySyntax:true, legalComments:'inline',
    define:{__WUSHAN_BUNDLED__:'true', __WUSHAN_SITE__:JSON.stringify(names),
      'process.env.WS_NO_BUFFER_UTIL':'true', 'process.env.WS_NO_UTF_8_VALIDATE':'true'},
    banner:{js:"import {createRequire as createNodeRequire} from 'node:module'; const require = createNodeRequire(import.meta.url);"}
  })
  const parts = Object.values(metafile.outputs)
  if (parts.length !== 1 || parts[0].imports.some(i => !isBuiltin(i.path))) {
    throw Error('Local bundle must be one file with only Node built-in imports')
  }
  const read = path => readFile(resolve(root, path), 'utf8')
  const notices = ['Wushan Engine — MIT\n' + await read('LICENSE-MIT')]
  const packages = new Set()
  for (const [path, use] of Object.entries(parts[0].inputs)) {
    const dep = path.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/)
    if (dep && use.bytesInOutput) packages.add(dep[1])
  }
  for (const name of [...packages].sort()) {
    const pkg = JSON.parse(await read('node_modules/' + name + '/package.json'))
    notices.push(name + ' ' + pkg.version + ' — ' + pkg.license + '\n' + await read('node_modules/' + name + '/LICENSE'))
  }
  const header = notices.join('\n').split('\n').map(s => '// ' + s).join('\n')
  await mkdir(dirname(output), {recursive:true})
  await writeFile(output, header + '\n' + outputFiles[0].text)
  console.log('已生成 ' + output + '（' + names.length + ' 个站点文件）')
}

async function serve(names) {
  const {startServer} = await import('./server.ts')
  const port = process.env.PORT ?? '4396'
  if (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535) throw Error('PORT 应为 1 到 65535 的整数。')
  if (port === '4187') throw Error('4187 是开发预览端口，请改用其他端口以便同址联机。')
  const base = resolve(fileURLToPath(new URL('./site/', import.meta.url)))
  if (!(await lstat(base)).isDirectory()) throw Error('请把游戏目录 site 放在启动器旁。')
  const root = await realpath(base)
  const allowed = new Set(names)
  async function regular(path) {
    const info = await lstat(path)
    if (!info.isFile() || await realpath(path) !== path) throw Error('Invalid site file')
    return info
  }
  await regular(join(root, 'play.html'))
  async function site(req, res) {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, {Allow:'GET, HEAD'}).end()
      if (req.url === '/healthz') return res.writeHead(200, {'Content-Type':'text/plain', 'Cache-Control':'no-store'}).end('ok\n')
      const path = decodeURIComponent(req.url.split('?', 1)[0])
      const name = path === '/' ? 'play.html' : path.slice(1)
      if (!path.startsWith('/') || !allowed.has(name)) return res.writeHead(404).end()
      const source = join(root, name)
      const info = await regular(source)
      const file = await open(source, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
      try {
        const stat = await file.stat()
        if (!stat.isFile() || stat.dev !== info.dev || stat.ino !== info.ino) return res.writeHead(404).end()
        // The engine decodes .gz itself. These bytes have no HTTP Content-Encoding.
        const headers = {
          'Content-Type':mime[extname(name)], 'Content-Length':stat.size,
          'Cache-Control':'no-store', 'Referrer-Policy':'no-referrer',
          'X-Content-Type-Options':'nosniff', 'X-Frame-Options':'DENY', 'Cross-Origin-Resource-Policy':'same-origin'
        }
        let range
        if (name.endsWith('.mp4')) {
          headers['Accept-Ranges'] = 'bytes'
          const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range)
          if (match) {
            const start = Number(match[1]), end = Math.min(Number(match[2] || stat.size), stat.size - 1)
            if (start > end) return res.writeHead(416, {'Content-Range':'bytes */' + stat.size}).end()
            headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + stat.size
            headers['Content-Length'] = end - start + 1
            range = {start, end}
          }
        }
        res.writeHead(range ? 206 : 200, headers)
        if (req.method === 'HEAD') res.end()
        else await pipeline(file.createReadStream(range), res)
      } finally { await file.close() }
    } catch {
      if (res.headersSent) res.destroy()
      else res.writeHead(404).end()
    }
  }
  const server = await startServer({host:'127.0.0.1', port:Number(port), heartbeatMs:4000, site})
  console.log('游历五山 · http://127.0.0.1:' + server.port + '/')
  console.log('在本机另开窗口，即可通过「同行」加入房间。按 Ctrl+C 关闭游戏服务。')
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { void server.close() })
}

// esbuild drops the build branch when generating the standalone launcher.
if (typeof __WUSHAN_BUNDLED__ === 'undefined') await bundle()
else await serve(__WUSHAN_SITE__).catch(e => {
  const reason = e.code === 'EADDRINUSE' ? '端口已占用，请设置 PORT 更换端口。' :
    e.code === 'ENOENT' ? '找不到 site/play.html，请完整解压游戏。' : e.message
  console.error('启动失败 · ' + reason)
  process.exitCode = 1
})

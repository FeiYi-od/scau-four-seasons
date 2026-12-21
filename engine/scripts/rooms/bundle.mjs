// SPDX-License-Identifier: MIT
import {build} from 'esbuild'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {isBuiltin} from 'node:module'
import {dirname, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

if (!process.argv[2]) throw new Error('Usage: node scripts/rooms/bundle.mjs local/wushan-room.mjs')
const output = resolve(process.argv[2])
if (!output.endsWith('.mjs') || output === fileURLToPath(import.meta.url)) throw new Error('Choose a distinct .mjs output path')
const root = fileURLToPath(new URL('../../', import.meta.url))
const {outputFiles, metafile} = await build({
  absWorkingDir:root, entryPoints:['scripts/rooms/main.ts'],
  platform:'node', target:'node22', format:'esm', bundle:true, write:false, metafile:true,
  minifySyntax:true, legalComments:'inline',
  // ws includes portable implementations. Never load optional native modules from the destination.
  define:{'process.env.WS_NO_BUFFER_UTIL':'true','process.env.WS_NO_UTF_8_VALIDATE':'true'},
  banner:{js:"import {createRequire as createNodeRequire} from 'node:module'; const require = createNodeRequire(import.meta.url);"}
})
const parts = Object.values(metafile.outputs)
if (parts.length !== 1 || parts[0].imports.some(i => !isBuiltin(i.path))) {
  throw new Error('Room bundle must be one file with only Node built-in imports')
}

const read = rel => readFile(resolve(root, rel), 'utf8')
const notices = ['Wushan Engine — MIT\n' + await read('LICENSE-MIT')]
const packages = new Set()
for (const [path, use] of Object.entries(parts[0].inputs)) {
  const dep = path.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/)
  if (dep && use.bytesInOutput) packages.add(dep[1])
}
for (const name of [...packages].sort()) {
  const pkg = JSON.parse(await read('node_modules/' + name + '/package.json'))
  const license = await read('node_modules/' + name + '/LICENSE')
  notices.push(name + ' ' + pkg.version + ' — ' + pkg.license + '\n' + license)
}
const header = notices.join('\n').split('\n').map(s => '// ' + s).join('\n')
await mkdir(dirname(output), {recursive:true})
await writeFile(output, header + '\n' + outputFiles[0].text)
console.log('Wushan room server: ' + output + ' (' + Buffer.byteLength(outputFiles[0].text) + ' bytes before notices)')

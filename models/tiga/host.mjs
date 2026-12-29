// Run the repository's campus compiler with one in-memory browser entry.
// Its assets, license list and loading page stay owned by the engine build.
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const engine = new URL('../../engine/', import.meta.url)
const compiler = new URL('scripts/build.mjs', engine)
const entry = readFileSync(new URL('play/campus.ts', import.meta.url), 'utf8')

process.chdir(fileURLToPath(engine))
process.env.WUSHAN_OUTPUT = fileURLToPath(new URL('preview/', import.meta.url))
// HTTP-only campus assets. Do not duplicate the entire world in offline HTML.
process.argv = [process.execPath, fileURLToPath(compiler), '--map=campus', '--dev']
const hook = registerHooks({
  load(url, context, next) {
    if (url !== compiler.href) return next(url, context)
    const source = readFileSync(compiler, 'utf8')
    const marker = "entryPoints:['src/app/index.ts']"
    if (source.split(marker).length !== 2) throw Error('无法定位引擎的校园入口，请核对五山版本')
    const stdin = {sourcefile:'campus.ts', loader:'ts', resolveDir:fileURLToPath(new URL('src/app/', engine)), contents:entry}
    return {format:'module', shortCircuit:true, source:source.replace(marker, () => 'stdin:' + JSON.stringify(stdin))}
  }
})
try {
  await import(compiler.href)
} finally {
  hook.deregister()
}

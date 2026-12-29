// Each stage releases its mesh, image and animation buffers before the next.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

for (const script of ['buildNew.mjs', 'bake-tiga.mjs', 'variants.cjs']) {
  const entry = fileURLToPath(new URL(script, import.meta.url))
  execFileSync(process.execPath, [entry, ...process.argv.slice(2)], { stdio: 'inherit' })
}

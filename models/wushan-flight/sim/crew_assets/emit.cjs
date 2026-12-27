// SPDX-License-Identifier: MIT
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib')
const engine=path.resolve(process.argv[2]), build=require('esbuild').buildSync
const author=fs.readFileSync(path.join(engine,'LICENSE-MIT'),'utf8')
const data=z.gunzipSync(fs.readFileSync(path.join(engine,'public/models/player.bin.gz')))
const output=build({entryPoints:[path.join(engine,'src/view/avatar.ts')],bundle:true,format:'esm',platform:'browser',target:'es2021',external:['three','three/*'],write:false,legalComments:'inline',minify:true})
const moduleText='/*!\nCampus rig from scau-wushan/engine\n'+author+
 '\nStudent body: Young Man in White T-Shirt by Mint, CC0 1.0.\n*/\n'+
 output.outputFiles[0].text+'\nexport const playerMesh=Uint8Array.from(atob("'+data.toString('base64')+'"),c=>c.charCodeAt(0)).buffer\n'
fs.writeFileSync(path.join(__dirname,'campus.js'),moduleText)

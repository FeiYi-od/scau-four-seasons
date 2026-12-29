const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict')
function digest(rel){return crypto.createHash('sha256').update(fs.readFileSync(path.resolve(__dirname,rel))).digest('hex')}
const buildings={qn:'qilin-36.blend',th:'Tianhe.blend',hua:'huashan-12-13.blend',yan:'yanshan-8.blend'}
module.exports=record=>{
 assert.equal(record.model,digest('../../../Wushan-parts/tiga/迪迦复合型-53米.glb'),'The model has changed. Render this camera again.')
 if(['fenster','court'].includes(record.shot))assert.equal(record.extension,digest('balcony.py'))
 assert.equal(record.program,digest('location.py'))
 assert.equal(record.importer,digest('import_model.py'))
 assert.equal(record.framing,digest('frames.py'))
 assert.equal(record.building,digest(buildings[record.site]))
 assert.equal(record.environment,digest('sky.hdr'))
 return record.model
}

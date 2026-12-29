// Extract from the original pixel grid without relighting or upsampling.
const path=require('node:path'),sharp=require('sharp'),assert=require('node:assert/strict')
const frame={
    raised:[.210,.546,3016,2640],
    distance:[.651,.59,3592,2232],
    satin:[.294,.74,4180,3750],
    brace:[.272,.657,3832,2444],
    fenster:[.149,.622,3584,2872],
    court:[.51,.617,3440,2560]
}
async function exportArm(camera) {
    const [x,y,width,height]=frame[camera]
    const original=sharp(path.join(__dirname,camera+'-16384.png'))
    const m=await original.metadata()
    assert.equal(Math.max(m.width,m.height),16384)
    const left=Math.round(m.width*x-width/2),top=Math.round(m.height*y-height/2)
    await original.extract({left,top,width,height}).png({compressionLevel:4}).toFile(path.join(__dirname,camera+'-arm.png'))
    console.log(camera,'arm',width,height)
}
if(require.main===module){
    const shots=process.argv.slice(2)
    ;(async()=>{for(const camera of (shots.length?shots:Object.keys(frame)))await exportArm(camera)})().catch(e=>{console.error(e);process.exitCode=1})
}
module.exports=exportArm

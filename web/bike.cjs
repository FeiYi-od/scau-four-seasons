const fs=require("fs"),z=require("zlib"),{expandCells}=require("./source/web/src/decoder.js");
const raw=z.gunzipSync(fs.readFileSync("./source/web/assets/blue.bin.gz")),buf=expandCells(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
fs.writeFileSync('blue.bin',Buffer.from(buf));

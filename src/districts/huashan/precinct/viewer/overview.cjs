// SPDX-License-Identifier: GPL-3.0-only
const {modules}=require('./build.cjs'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require(path.join(modules,'playwright-core'));
(async()=>{
 const dir=path.resolve(process.argv[2]);
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
 const p=await browser.newPage({viewport:{width:1600,height:1180},deviceScaleFactor:1.5});
 await p.addInitScript(() => Object.defineProperty(Element.prototype, 'requestPointerLock', { value: undefined, configurable: true }));
 await p.addInitScript(() => Object.defineProperty(Element.prototype, 'requestPointerLock', { value: undefined, configurable: true }));
 const plate=(id,label)=>'<figure><img src="data:image/jpeg;base64,'+
 fs.readFileSync(path.join(dir,'views',id+'.jpg')).toString('base64')+'"><figcaption>'+label+'</figcaption></figure>';
 await p.setContent(`<!doctype html><meta charset="utf-8"><style>
 *{margin:0;box-sizing:border-box}
 body{background:#f4f0e6;color:#183f39;padding:0 40px;font:21px "Microsoft YaHei",sans-serif}
 header,footer{display:flex;justify-content:space-between;align-items:center}
 header{height:124px;border-top:10px solid #234940} h1{font:600 53px serif;letter-spacing:4px}
 header span{font-size:18px;letter-spacing:3px;text-align:right;line-height:1.6}
 article{display:grid;grid-template-columns:repeat(12,1fr);gap:15px 18px}
 figure{grid-column:span 4}figure:nth-child(-n+2){grid-column:span 6}
 img{width:100%;aspect-ratio:1.602;object-fit:cover;display:block}
 figcaption{padding-top:11px;line-height:32px;letter-spacing:1px}
 aside{margin:24px 0;border-top:1px solid #42675f;padding-top:17px}
 footer{font-size:18px;color:#43665c;letter-spacing:1.2px}b{color:#984b33;font-size:17px}
 </style><header><h1>华山　西湖两岸</h1><span>华南农业大学　 /　分区模型<br>SCAU　·　HUASHAN</span></header><article>
 ${plate('li','<b>01</b>　利寅楼　／　平顶外观')}${plate('pair','<b>02</b>　原农林化学馆与原农学馆')}
 ${plate('C22','<b>03</b>　二号楼　／　二层剖视')}${plate('lake','<b>04</b>　西湖与宿舍群')}${plate('track','<b>05</b>　运动场与双泳池')}
 </article><aside><footer><span>模型渲染　·　老楼室内依据修缮方案，配景与局部标高为推定</span><span>© OpenStreetMap contributors</span></footer></aside>`);
 await p.screenshot({path:path.join(dir,'华山总览.jpg'),quality:94});
 const content=[['nightlake','西湖石拱桥与运动场'],['fieldback','西看台与场后三栋配楼'],['nightdorm','宿舍退台与停车区'],['plaza','华山路分类驿站'],['activity','新学活圆厅与侧翼'],['fair','圆厅招聘会'],['career','109 业问大厅'],['rear','宿舍区方向外立面']];
 await p.setViewportSize({width:1600,height:1560});
 await p.evaluate(async html=>{
   document.querySelector('h1').textContent='华山　从西湖到新学活';
   document.querySelector('article').innerHTML=html;
   document.querySelector('footer span').textContent='实拍对照建模　·　图中为三维渲染，配楼定位、室内布局与灯光为估计';
   await Promise.all([...document.images].map(im=>im.decode()));
 },content.map(([k,s],i)=>plate(k,'<b>0'+(i+1)+'</b>　'+s)).join(''));
 await p.screenshot({path:path.join(dir,'西湖与新学活.jpg'),quality:94});
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

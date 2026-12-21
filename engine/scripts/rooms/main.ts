// SPDX-License-Identifier: MIT
import {createInterface} from 'node:readline/promises'
import {networkChoices,serverOptions} from './game'
import {startServer} from './server'

/** Select a specific adapter, never 0.0.0.0. An empty answer cannot expose a LAN port. */
async function menu(){
  const io=createInterface({input:process.stdin,output:process.stdout})
  try{
    console.log('\n  五山同行    /    游历五山\n')
    console.log('  1    在本机试玩        同一台电脑开两个窗口')
    console.log('  2    局域网发链接      朋友可用浏览器进入，首次会传完整游戏')
    console.log('  3    仅传联机数据      每个人都已下载同一版 wushan.html')
    console.log('  0    退出\n')
    const choice=(await io.question('请选择，直接回车只在本机开放  ')).trim()||'1'
    if(choice==='0')return
    if(choice==='1')return serverOptions(['--game'],{ROOM_PORT:process.env.ROOM_PORT})
    if(choice!=='2'&&choice!=='3')throw Error('请输入 0、1、2 或 3。')
    console.log('只在可信局域网使用，不要将端口暴露在公网。')
    const hosts=[...networkChoices()]
    if(!hosts.length)throw Error('未找到局域网地址，请连接 Wi-Fi 或以太网。')
    let host=hosts[0]
    if(hosts.length>1){
      hosts.forEach((h,i)=>console.log('  '+(i+1)+'    '+h))
      const ix=Number((await io.question('选择与朋友同一局域网的地址编号  ')).trim())
      if(!Number.isInteger(ix)||ix<1||ix>hosts.length)throw Error('未选择有效地址。')
      host=hosts[ix-1]
    }
    return serverOptions([choice==='2'?'--game':'--files','--lan'],{ROOM_HOST:host,ROOM_PORT:process.env.ROOM_PORT})
  }finally{io.close()}
}
async function run(){
  const args=process.argv.slice(2)
  const interactive=args.length===1&&args[0]==='--menu'
  const options=interactive?await menu():serverOptions(args,process.env)
  if(!options)return
  const server=await startServer(options)
  const host=options.host!
  const authority=(host.includes(':')?'['+host+']':host)+':'+server.port
  if(options.game)console.log('游历五山 · http://'+authority+'/')
  else console.log('五山房间服务 · ws://'+authority+'/room')
  if(interactive){
    if(!options.game)console.log('各自打开本地 wushan.html，到「同行 → 房间服务」填入以上地址。')
    else console.log('在浏览器打开上方网址，进入校园后按 F2，或从游戏手机打开「同行」。')
    console.log('可创建好友房发邀请，或在公共大厅找同一台服务上的朋友。')
    console.log('开房期间保留这个窗口。按 Ctrl+C 停服，房间随即关闭。')
  }
  for(const signal of ['SIGINT','SIGTERM'] as const)process.once(signal,()=>{void server.close()})
}
run().catch((e:NodeJS.ErrnoException)=>{
  const reason=e.code==='EADDRINUSE'?'端口已被占用，请检查是否已经开房，或设置 ROOM_PORT 换一个端口。':
    e.code==='ENOENT'?'找不到 wushan.html，请完整解压下载包。':e.message
  console.error('启动失败 · '+reason)
  process.exitCode=1
})

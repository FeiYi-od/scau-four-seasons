// SPDX-License-Identifier: MIT
import {registerModel} from './registry'

try{
  if(process.argv.length!==3)throw Error('node --import tsx scripts/avatar/register.ts <本地 GLB 或 VRM>')
  console.log(JSON.stringify(registerModel(process.argv[2]),null,2))
}catch(error){
  console.error(error instanceof Error?error.message:'无法登记角色模型')
  process.exitCode=1
}

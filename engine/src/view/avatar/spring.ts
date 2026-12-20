// SPDX-License-Identifier: MIT
// Closed-form critical damping keeps the release velocity through a change
// of target. There is no authored timing dependency on the display rate.
export class Spring {
  private v=0
  x=0
  move(target:number,k:number,dt:number,snap=false){
    if(snap){this.v=0;this.x=target;return}
    const dx=this.x-target,travel=(this.v+k*dx)*dt,decay=Math.exp(-k*dt)
    this.v=(this.v-k*travel)*decay
    this.x=target+(dx+travel)*decay
  }
}

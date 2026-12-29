import type {ModHost} from '../../src/mods/api'
export declare function session(host:ModHost & {panel:HTMLElement;modal:(show:boolean)=>void;resetForActivity:()=>void}):{
  draw(dt:number):void
  handle(action:string):boolean
  key(event:KeyboardEvent):boolean
  status():unknown
  dispose():void
}

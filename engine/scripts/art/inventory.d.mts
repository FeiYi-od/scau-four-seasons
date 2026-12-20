// SPDX-License-Identifier: MIT
export declare function artFiles(root:string):{
  regular:(path:string)=>boolean|undefined
  files:(path:string,deep?:boolean)=>string[]
  text:(path:string)=>string
  json:(path:string)=>unknown
}
export declare function assetId(relativePath:string):string
type InputFile={path:string;sha256:string}
export type ProjectExport={revision:string;entry:InputFile;modules:InputFile[];exporter:InputFile;parts:InputFile[]}
export type SiteRecord={projectExport?:ProjectExport;id:string;asset?:string;source?:string;codes:string[];digest:string;bytes:number;sha256:string;
  glbSHA256?:string;status?:string;collection:string}
export type MapDocument={name:string;asset?:string;site:SiteRecord;role:'drawing'|'survey'|'revision'|'unassigned';
  source:string;file:string;pointer:string}
export declare function mapDocuments(root:string):MapDocument[]
export declare function inventory(root:string,options?:{withSources?:boolean}):Promise<{
  schema:number
  assets:Array<{id:string;file:string;kind:string;sha256:string;bytes:number;refs:Array<{source:string;pack?:string}>}>
  totals:{count:number;bytes:number;byKind:Record<string,{count:number;bytes:number}>}
  duplicates:Array<{sha256:string;files:string[]}>
  notices:string[]
}>

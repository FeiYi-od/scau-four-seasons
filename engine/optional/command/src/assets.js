// The approved game pack resolves its own blobs locally, with no asset requests.
let files=null;
export const hasAsset=name=>!files||files.has(name);
export const assetURL=name=>{
 if(!files)return '/'+name;
 const local=files.get(name);
 if(!local)throw Error('未打包资源 '+name);
 return local
};
export function assetBundle(next){
 if(files)for(const url of files.values())URL.revokeObjectURL(url);
 files=next
}

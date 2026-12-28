// The approved game pack resolves its own blobs locally, with no asset requests.
let files=null;
export const assetURL=name=>files?.get(name)??('/'+name);
export function assetBundle(next){
 if(files)for(const url of files.values())URL.revokeObjectURL(url);
 files=next
}

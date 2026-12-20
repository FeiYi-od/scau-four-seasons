# SPDX-License-Identifier: MIT
"""Write optional regional art with its source hash. No GLB edits or recompilation."""
import argparse
from fixed import *

def publish(folder,root):
    book=read(folder/'overlaps.json')
    index={}
    # Arena and the two-detail Huize assembly have independent render paths.
    # Only install plans for the standard, signed campus placement path.
    for key,plan in book.items():
        if key in ('arena','huize'):continue
        require(key.isalnum(),'Invalid key')
        name=f'campus/art/{key}.json.gz'
        data=gzip.compress(json.dumps(plan,separators=(',',':'),ensure_ascii=False).encode(),compresslevel=9,mtime=0)
        file=root/'public'/name
        file.parent.mkdir(exist_ok=True,parents=True)
        file.write_bytes(data)
        index[key]=dict(model=plan['sha256'],path=name,sha256=sha256(data).hexdigest(),bytes=len(data))
    write(root/'content/authoring/campus-art.json',index,True)
    print(len(index),'regional art packages',sum(r['bytes']for r in index.values()),'bytes')
if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('folder',type=Path);cli.add_argument('root',type=Path)
    args=cli.parse_args()
    publish(args.folder,args.root)

# SPDX-License-Identifier: MIT
"""Reconcile graded shore samples against the visible R78 triangle stack.

The original road-support grid sometimes crosses a cut bank at road height.
The dry bank and the top of the lake are both measured in the geometry.
Only the submerged channel below these samples is a game simulation.
"""
from common import *
from shapely import polygons, points, STRtree
from scipy.ndimage import distance_transform_edt, maximum_filter
import argparse


def sample_faces(pts, chunks):
    """Top surface per semantic layer at each horizontal sample point."""
    result=np.full((10,len(pts)), -np.inf)
    index=STRtree(points(pts))
    for faces,kinds in chunks:
        if len(faces)==0:continue
        rows,i=index.query(polygons(faces[:,:,[0,2]]),predicate='intersects')
        a,b,c=faces[rows].astype('f8').transpose(1,0,2)
        dx=pts[i,0]-a[:,0];dz=pts[i,1]-a[:,2]
        du,dy,dv=(b-a).T
        eu,ey,ev=(c-a).T
        det=du*ev-dv*eu
        valid=abs(det)>.00001
        det[~valid]=1
        y=a[:,1]+((dx*ev-dz*eu)*dy+(dz*du-dx*dv)*ey)/det
        np.maximum.at(result,(kinds[rows[valid]],i[valid]),y[valid])
    return result


def patches(band):
    # Fast conservative rejection of triangle groups away from the bank.
    halo=maximum_filter(band,9)
    for p,rgb,k,n,_ in get_meshes('ground'):
        valid=np.isin(k,[0,3,4,5,7,8,9]) & (np.abs(n[:,2])>87)
        if not valid.any():continue
        p,k=p[valid],k[valid].copy()
        stone=(k==0)&(rgb[valid,0]==[179,171,146]).all(axis=1)
        k[stone]=2
        cx,_,cz=p.mean(1).T
        keep=halo[np.clip(((cz-Z)/STEP).astype(int),0,halo.shape[0]-1),
                  np.clip(((cx-X)/STEP).astype(int),0,halo.shape[1]-1)]
        keep|=(np.ptp(p[:,:,0],1)>7)|(np.ptp(p[:,:,2],1)>7)
        yield p[keep],k[keep]


def grade(grid,wet,omit,verbose=False):
    near=distance_transform_edt(~wet.astype(bool))*STEP
    band=(near<9.) & (distance_transform_edt(wet.astype(bool))*STEP<9.)
    # Special authored surface pages override the grid. Their boundary
    # vertices, bridge decks and lower streets must retain the old datum.
    band&=~maximum_filter(np.pad(omit.astype(bool),((0,1),(0,1))),size=5)
    j,i=np.nonzero(band)
    pts=np.column_stack([i*STEP+X,j*STEP+Z]).astype('f8')
    top=sample_faces(pts,patches(band))
    old=grid[j,i].copy()
    sheet,land=top[3],np.maximum(top[4],top[2])
    # No bridge, path, fabricated deck, painted court or entrance may be
    # replaced by a patch that happens to be below it.
    cover=top[[0,5,7,8,9]].max(axis=0)
    dry=(wet[j,i]==0)&np.isfinite(land)&(cover<land-.045)&(sheet<land)
    dry&=(old-land>.085)&(old-land<3.6)
    water=(wet[j,i]!=0)&np.isfinite(sheet)&(cover<sheet-.045)&(land<sheet)
    water&=(old>sheet+.16)&(old<sheet+4.2)
    blend=np.clip((9.-near[j,i])/4.5,0.,1.)
    corrected=old.copy()
    corrected[dry]+=blend[dry]*(land[dry]-old[dry])
    corrected[water]=sheet[water]-.009
    revised=grid.copy()
    revised[j,i]=np.round(corrected*100)*.01
    if verbose:
        print('Bank samples:',int(dry.sum()),'dry,',int(water.sum()),'water, max correction',round(float((old-corrected).max()),3))
        print('Steep neighbour pairs before / after:',*[int(sum((abs(np.diff(g,axis=a))>1.58).sum() for a in (0,1))) for g in (grid,revised)])
    return revised


def update(write=False):
    from roots import plant,SCALE
    atlas_file=SOURCE/'atlas.json'
    atlas=json.loads(atlas_file.read_text())
    contact=DEST/'surface.bin.gz'
    compressed=contact.read_bytes()
    if hashlib.sha256(compressed).hexdigest()!=atlas['contact']['sha256']:
        raise ValueError('Contact digest mismatch')
    raw=gzip.decompress(compressed)
    head=4+struct.unpack('<I',raw[:4])[0]
    header=json.loads(raw[4:head])
    c=W//STEP+1;r=H//STEP+1;n=c*r
    grid=np.frombuffer(raw,'u1',n*2,head).reshape(2,n).T.copy().view('<i2').reshape(r,c).cumsum(axis=1)*.01
    start=head+n*2
    def bits(rows,cols):
        nonlocal start
        count=(rows*cols+7)//8
        field=np.frombuffer(raw,'u1',count,start)
        start+=count
        return np.unpackbits(field,bitorder='little',count=rows*cols).reshape(rows,cols)
    wet=bits(r,c)
    omit=bits(r-1,c-1)
    end=start+header['trees']*12
    if end+sum(row[3]*18 for row in header['pages'])!=len(raw):raise ValueError('Unexpected surface layout')
    original=field('under').astype('f8')
    candidate=grade(original,wet,omit,True)
    affected=abs(original-candidate)>.004
    changed=affected & (abs(grid-candidate)>.004)
    if np.any(changed & (abs(grid-original)>.004)):raise ValueError('An unrelated height change overlaps the bake')
    def trees(g):
        a,_=plant(g,wet,omit)
        return np.rint(a*SCALE).astype('<i2')
    old=trees(grid)
    if old.view('u1').reshape(-1,12).T.tobytes()!=raw[start:end]:
        raise ValueError('Original roots do not match this source')
    grid[affected]=candidate[affected]
    new=trees(grid)
    print('Sample changes',int(changed.sum()),'grounded trunks',int((new[:,1]!=old[:,1]).sum()))
    if not changed.any():return
    if not write:raise ValueError('Out of date. Use --write to apply this correction.')
    delta=np.rint(grid*100).astype('<i2')
    delta[:,1:]-=delta[:,:-1]
    packed=delta.view('u1').reshape(-1,2).T.tobytes()
    bodies=new.view('u1').reshape(-1,12).T.tobytes()
    data=raw[:head]+packed+raw[head+n*2:start]+bodies+raw[end:]
    atlas['contact']=store(contact,zipped(data))
    atlas_file.write_text(json.dumps(atlas,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
    print(atlas['contact'])


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--write',action='store_true')
    update(parser.parse_args().write)

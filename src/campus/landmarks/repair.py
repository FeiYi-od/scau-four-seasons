# SPDX-License-Identifier: GPL-3.0-only
"""Fix a capped coping ring in a previous in-progress export. Safe on corrected meshes."""
def repair_pool_lip():
    import bpy,bmesh
    count=0
    for ob in bpy.data.objects:
        if ob.type!='MESH' or not ob.name.startswith('狮头喷水池 ∙ 圆池'):continue
        bm=bmesh.new()
        bm.from_mesh(ob.data)
        bad=[f for f in bm.faces if len(f.verts)==80 and f.calc_area()>21 and .51<f.calc_center_median().z<.56]
        if bad:
            count+=len(bad)
            bmesh.ops.delete(bm,geom=bad,context='FACES_ONLY')
            bm.to_mesh(ob.data)
            ob.data.update()
        bm.free()
    return count
if __name__=='__main__':print('removed pool caps',repair_pool_lip())

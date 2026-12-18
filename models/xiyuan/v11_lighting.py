# SPDX-License-Identifier: MIT
"""Balance shaded views against outdoor daylight without changing the other cameras."""
import bpy
def balance(scene):
    frames={m.camera.name:m.frame for m in scene.timeline_markers if m.camera}
    group=bpy.data.collections.new('V11 · 棚下漫射与柜台照明')
    scene.collection.children.link(group)
    def area(name,loc,power,width,depth,colour,angle=0):
        data=bpy.data.lights.new(name,'AREA')
        data.shape='RECTANGLE';data.size=width;data.size_y=depth;data.color=colour
        lamp=bpy.data.objects.new(name,data);group.objects.link(lamp)
        lamp.location=loc;lamp.rotation_euler.z=angle
        return data,power
    sources={k:[] for k in ('terrace','teaShop','frontStalls')}
    for x in (-7,-1,5,11):
        for y in (13,20):
            sources['terrace'].append(area('棚面透光',(x,y,9.75),278,6.4,6.8,(.84,.99,1.)))
    for x,y in ((48.9,40.2),(48.5,43.49),(50,44.9)):
        sources['teaShop'].append(area('饮品操作台',(x,y,7.36),68,1.52,.52,(1.,.916,.8),-.7))
    for x,y in ((44,39.8),(46.15,37.75),(45.6,43.66)):
        sources['teaShop'].append(area('门前补光',(x,y,8.43),181,2.86,2.32,(1.,.959,.91)))
    for x,y in ((41.95,41.18),(44.64,44.23),(47.46,47.17)):
        sources['frontStalls'].append(area('入口档口补光',(x,y,8.54),92,3.36,1.16,(1.,.93,.81),.8128))
    for key,lights in sources.items():
        frame=frames[key]
        for data,power in lights:
            for t,value in [(frame-1,0),(frame,power),(frame+1,0)]:
                data.energy=value;data.keyframe_insert('energy',frame=t)
        scene.frame_set(frame)
        scene.view_settings.exposure=.29 if key=='teaShop' else .15
        scene.view_settings.keyframe_insert('exposure',frame=frame)
    scene.frame_set(1)

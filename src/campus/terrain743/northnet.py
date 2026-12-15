# SPDX-License-Identifier: GPL-3.0-only
"""Grade-separated northern roads. Geometry from the supplied OSM snapshot,
profile controls in metres for illustration, not a survey or construction design."""
import numpy as np,shapely as sh
from shapely import LineString,Point
from shapely.ops import linemerge,substring
from scipy.interpolate import PchipInterpolator
chains={-101:[366265618,365846134,365846133,365838725,365838726,365838722,365838721],-102:[365834816,365838720,205491399,365838724,365838723,365846135,120195438]}
northnames={-101:('北环 · 广州环城高速东行',11.49,1.06),-102:('北环 · 广州环城高速西行',11.49,1.06),
 -103:('北环 · 立交东南行',11.67,1.04),-104:('北环 · 立交西北行',11.67,1.04),-105:('北环 · 立交北行',5.82,.94)}
bores={-106,-107,-108,-109}
northnames[-110]=('南侧 · 跨快速路慢行桥',2.66,.52)
northnames.update({-106:('北环 · 西侧服务通道',5.04,.42),-109:('北环 · 南侧服务通道',5.04,.42),-107:('汇景北路 · 东行下穿',8.02,.59),-108:('汇景北路 · 西行下穿',8.02,.59)})
extra={i for a in chains.values()for i in a}|{645311544,123630309,40106426,1557640939,1557640940,40106450,914297526,914297527,914297528,914297529,653548721,914297531,914297530,205482905,442159757}
def piece(i,l):
 if i in extra:return None
 if i==914297525:return substring(l,0,l.length-73.)
 if i==738715333:return substring(l,0,l.length-82.)
 if i==205482907:return substring(l,111.,l.length)
 if i==442159756:return substring(l,82.,l.length)
 if i==442359268:return substring(l,0,l.length-111.)
 if i==256584874:return substring(l,0,l.length-88.)
 if i==123630266:return substring(l,117.,l.length)
 if i==40106427:return substring(l,119.,l.length)
 return l
def northpaths(ids):
 def line(i):return LineString(ids[i]['xy'])
 def glue(st):
  l=linemerge(st)
  assert l.geom_type=='LineString',l.geom_type
  if Point(l.coords[0]).distance(Point(st[0].coords[0]))>.2:l=LineString(list(l.coords)[::-1])
  assert Point(l.coords[0]).distance(Point(st[0].coords[0]))<.025
  return l
 out={i:glue([line(q)for q in a])for i,a in chains.items()}
 out[-103]=glue([substring(line(256584874),line(256584874).length-88.,line(256584874).length),line(645311544),substring(line(123630266),0.,117.)])
 out[-104]=glue([line(1557640940),line(123630309),line(1557640939)])
 out[-105]=glue([line(40106450),line(40106426),substring(line(40106427),0.,119.)])
 def lead(i,v):return substring(line(i),line(i).length-v,line(i).length)
 out[-106]=glue([line(i)for i in (914297526,914297527,914297529,914297528,653548721)])
 out[-109]=glue([lead(914297525,73.),line(914297531),line(914297530)])
 out[-107]=glue([lead(738715333,82.),line(205482905),substring(line(205482907),0,111.)])
 out[-108]=glue([lead(442359268,111.),line(442159757),substring(line(442159756),0,82.)])
 out[-110]=line(205488214)
 return out
def makecurve(i,g,tie):
 l=g[i];L=l.length;a,b=tie(l)
 if i==-110:
  anchors=[(0,a-.119),(33.,9.87),(65.,11.23),(87.,11.18),(118.,9.70),(183.,6.21),(238.,2.14),(L,b-.119)]
 elif i==-106:
  p=tie(LineString([(432.568,534.446),(449.188,531.068)]))[0]
  anchors=[(0,a),(34,a-.38),(116,-5.21),(183,-8.25),(224,-8.72),(272,-9.39),(310,-10.99),(321,-10.91),(341,-9.78),(399,-5.82),(426.5,p),(L,b)]
 elif i==-109:anchors=[(0,a),(24,a-1.45),(78,-7.79),(100,-8.03),(137,-8.32),(L,b+.011)]
 elif i in (-107,-108):
  # Synced grades on the west and east approach. Floor below the roundabout.
  west,east=(a,b)if i==-107 else (b,a)
  pts=[(0.,west),(44.,west-2.18),(118.,-3.56),(158.,-4.50),(216.,-4.61),(242.,-3.65),(332.,1.81),(L,east)]
  anchors=pts if i==-107 else [(L-u,v)for u,v in pts[::-1]]
 elif i in (-101,-102):
  # Match vertical levels on the two divided carriageways at the actual crossings.
  if i==-101:
   anchors=[(0,.53),(65,.62),(221,-.21),(405,1.46),(535,1.32),(702,4.65),(852,1.53),(1060,-.32),(1180,1.54),
   (1289,3.46),(1375.3,2.309),(1420,2.35),(1518,4.62),(1535,4.52),(1606,1.37),(1638,.19),(1707,-2.71),(1795,-5.41),(1926.7,-7.156),
   (1978,-7.23),(2034,-6.83),(2098,-5.92),(2181,-3.62),(2260,-4.42),(2391,-7.13),(2486,-6.19),(2541,-6.53),
   (2710,-11.88),(2841,-12.14),(2903,-11.05),(3000,-13.90),(3091,-15.42),(L,-14.43)]
  else:
   anchors=[(0,-14.41),(172,-15.38),(260,-13.88),(360,-11.),(421,-12.06),(548,-11.97),(718,-6.50),(782,-6.18),(861,-7.12),
   (1000,-4.41),(1081,-3.62),(1157,-5.95),(1230,-6.94),(1281,-7.23),(1338,-7.22),(1474.7,-5.73),
   (1564,-2.52),(1649,.44),(1672,1.46),(1745,4.64),(1758,4.63),(1856,2.34),(1902,2.26),(1994,3.45),(2119,1.35),
   (2202.1,-.635),(2390,1.45),(2558,4.68),(2720,1.37),(2847,1.54),(3033,-.18),(3205,.72),(L,.62)]
 elif i==-103:
  anchors=[(0,a),(28,a+1.16),(85,3.16),(151,6.93),(209,8.36),(257,8.36),(278,8.03),(299,7.03),(341,4.93),(397,1.71),(L,b)]
 elif i==-104:
  anchors=[(0,a),(33,a+1.46),(90,1.68),(149,5.38),(183,7.31),(215,8.43),(271,8.51),(326,6.99),(393,3.22),(450,0.12),(L,b)]
 else:
  anchors=[(0,a),(21,-4.05),(72,-1.01),(127,2.42),(162,3.97),(188,4.16),(215,3.46),(281,-.21),(L,b)]
 cub=PchipInterpolator(*np.asarray(anchors).T)
 if i==-101:
  def matched(u):
   a=np.clip((21.-np.abs(u-1429.))/16.,0.,1.)
   return cub(u)-.055*a*a*(3.-2.*a)
  return matched
 return cub

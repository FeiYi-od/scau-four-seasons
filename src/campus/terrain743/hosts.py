# SPDX-License-Identifier: GPL-3.0-only
from base74 import *
import csv
from collections import Counter
def check(folder):
 pad=read('model/pad.json')
 M=read('model/moves.json')
 R={n:row[2] for n,*row in list(csv.reader(open('model/attachment.csv',encoding='utf-8-sig')))[1:]}
 B=read('bases/map.json')
 rows=[]
 for n,v in B.items():
  if n not in M:continue
  i=v[2]
  if i not in pad or M[n][0]!='Z':continue
  z=M[n][1]
  if isinstance(z,list):z=z[0]
  expected=pad[i][4]-pad[i][3];d=z-expected
  if abs(d)>.021:rows.append([i,n,R[n],round(z,3),round(expected,3),round(d,3)])
 print('different',len(rows),Counter(x[2]for x in rows).most_common(6))
 for row in sorted(rows,key=lambda v:-abs(v[5]))[:13]:print(*row)
if __name__=='__main__':check('model')

# SPDX-License-Identifier: GPL-3.0-only
from pathlib import Path
import os,sys,subprocess as sp
base=Path(__file__).resolve().parent;root=base.parent;name=os.getenv('R27_FILE','Wushan_27a')
model='build/'+name+'.blend'
def run(file,scripts,**env):
 cmd=['blender','-b','--factory-startup','-t','8',file,'--python-exit-code','1']
 for s in scripts:cmd+=['-P',s]
 sp.run(cmd,cwd=root,check=True,env=dict(os.environ,**env))
if not (root/model).exists():run('build/Wushan_26b.blend',['retake27/assemble27.py'])
verify=['verify24.py','retake27/validate27.py']
for i,seq in enumerate(os.getenv('PASSES','12,13,12:0:960:8,12:-1:960:8;41,41:0:960:8').split(';')):
 if not seq:continue
 run(model,(verify if not i and not os.getenv('CHECKED') else [])+['retake27/expose27.py'],FRAMES=seq)

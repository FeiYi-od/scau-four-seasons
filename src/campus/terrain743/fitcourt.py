# SPDX-License-Identifier: GPL-3.0-only
"""Fit an asymmetric planted cut along the high side of the Yuehan site.
Survey marks close to the road boundary or inside existing buildings cannot
displace either structure. Control the shoulder grade rather than a pit."""
import numpy as np
from trend import smooth
def grade(X,Y,z,d,f,w,dp):
 sl=np.s_[401:502,514:603]
 x=X[sl];y=Y[sl];v=z[sl]
 def patch(x0,y0,sx,sy,key=0):
  return np.exp(-.5*(((x-x0+key*(y-y0))/sx)**2+((y-y0)/sy)**2))
 # East face of the old teaching block is above the site. Continue the bank
 # toward Yuehan Road and open a low terrace on the east side (fig. 4-5).
 a=patch(-634.8,381.,13.4,14.4,-.09)
 use=smooth((x+647.-.12*(y-381.))/10.)
 ab=1.-(1.-a*use)
 # Keep the survey interpolation outside the rigid foundation walls and
 # taper gently to high-side retaining strips. This is an inferred surface.
 clear=smooth(dp[sl]/4.4)*smooth((d[sl]-1.12)/5.75)*smooth((f[sl]-.61)/4.6)*smooth((w[sl]-1.2)/7.)
 target=5.83-.082*(x+635.2)+.003*(y-381.)
 delta=-(.98*ab)*np.maximum(0.,v-target)
 # Northern shoulder, where hill returns met the proposed site boundary.
 delta+=-.76*patch(-671.,418.,12.,10.)-.78*patch(-661.,397.,14.,8.)+.41*patch(-644.,415.,9.,10.)
 # Above the campus lane the shoulder rises into the ridge to the west.
 delta+=.34*patch(-681.,341.5,11.,10.)-.44*patch(-613.,331.,6.4,8.)
 v+=delta*clear
 return z

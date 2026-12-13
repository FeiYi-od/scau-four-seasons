#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
set -eu
cd "$(dirname "$0")"
TAKE=P W=1536 SPP=12 SHOTS=75,71,90,62,86,67,88,57,95,89,87,78,61,63,64,65,74,93,94,96,91-1,59-1,92-1,70-2,84-2,85-2,99-2,97-3,83-3,98-3 blender -b -t 14 build/Wushan_P.blend --python-exit-code 1 -P render24.py
TAKE=Hero24 W=3840 SPP=20 SHOTS=75,67,57,70-2,85-2,59-1,83-3 blender -b -t 14 build/Wushan_P.blend --python-exit-code 1 -P render24.py
TAKE=P W=1280 SPP=9 SHOTS=1,2,3,5,6,7,8,9,10,19,20,21,22,23,24,25,26,27,30,32,33,34,36,40,42,44,45,53,56,60,73,76,79,4-1,14-1,16-1,17-1,29-1,37-1,39-1,43-1,50-1,51-1,54-1,58-1,69-1,77-1,80-1,11-2,15-2,28-2,31-2,35-2,41-2,46-2,47-2,52-2,55-2,68-2,12-3,13-3,18-3,38-3,48-3,49-3,66-3,72-3,81-3,82-3 blender -b -t 14 build/Wushan_P.blend --python-exit-code 1 -P render24.py
TAKE=Witness24 W=1440 SPP=12 SHOTS=C11,C12,C13,C14,C21,C22,C23,C24,C31,C32,C33,C34,C41,C42,C43,C44 blender -b -t 14 build/Wushan_P.blend --python-exit-code 1 -P render24.py

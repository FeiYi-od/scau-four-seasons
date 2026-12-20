#!/bin/zsh
# SPDX-License-Identifier: MIT
# The key never passes through an argument, file or shell expansion.
set -e
exec /usr/bin/python3 -I - <<'PY'
from ctypes import CDLL, c_int32, c_uint32, c_void_p, c_char_p, byref, string_at
import getpass, os, subprocess, sys
service, account = b"cn.wushan.studio.tokenhub", b"creator"
def finish(message):
    print(message, flush=True)
    sys.exit(0)
manager = CDLL("/System/Library/Frameworks/Security.framework/Security")
find = manager.SecKeychainFindGenericPassword
find.argtypes=[c_void_p,c_uint32,c_char_p,c_uint32,c_char_p,c_void_p,c_void_p,c_void_p]
find.restype=c_int32
if find(None,len(service),service,len(account),account,None,None,None)==0:
    finish("已连接五山美术工坊。现有凭据未改动。")
print("五山美术工坊    ·    腾讯云 TokenHub", flush=True)
print("请在腾讯云为本项目创建专用 API Key，可访问范围选 Hy3D 3.6、Rigging、Motion。", flush=True)
print("仅保存到本机登录钥匙串。本步骤不发起生成、不扣费。", flush=True)
if sys.argv[1:] or os.getenv("WUSHAN_CHECK_ONLY")=="1":
    finish("尚未连接。")
subprocess.run(["/usr/bin/open","https://console.cloud.tencent.com/tokenhub/apikey"],check=True)
# Use a native masked field. No clipboard access, disk writes, or echo.
prompt='display dialog "粘贴五山项目专用的 TokenHub API Key。密钥只保存到这台 Mac 的登录钥匙串。" default answer "" with hidden answer buttons {"取消", "保存到钥匙串"} default button 2 cancel button 1 with title "五山美术工坊"'
r=subprocess.run(["/usr/bin/osascript","-e","activate","-e","set replyBox to "+prompt,"-e","return text returned of replyBox"],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
if r.returncode: finish("已取消，未保存密钥。")
key=r.stdout.strip()
if len(key)<16 or len(key)>512 or not all(32 < b < 127 for b in key):
    finish("输入不符合 API Key 格式，未保存。")
add=manager.SecKeychainAddGenericPassword
add.argtypes=[c_void_p,c_uint32,c_char_p,c_uint32,c_char_p,c_uint32,c_char_p,c_void_p]
add.restype=c_int32
status=add(None,len(service),service,len(account),account,len(key),key,None)
if status: finish("钥匙串未保存，错误编号 "+str(status))
finish("已保存到本机钥匙串，未发起生成。可以关闭此窗口。")
PY

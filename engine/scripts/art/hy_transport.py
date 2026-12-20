# SPDX-License-Identifier: MIT
"""Only this offline author's tool talks to TokenHub. Never bundled with the game."""
import json
from http.client import HTTPException
import os
import re
import ssl
import sys
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler, HTTPSHandler

ORIGIN = 'https://tokenhub.tencentmaas.com/v1/api/3d/'
MAX_SOURCE = 128 * 1024 * 1024

class StudioError(Exception):
    pass

def keychain(read=True):
    value = os.getenv("TOKENHUB_API_KEY", "").strip()
    if value:
        return value if read else True
    if sys.platform != "darwin":
        return None
    from ctypes import CDLL, c_int32, c_uint32, c_void_p, c_char_p, byref, string_at
    svc, account = b"cn.wushan.studio.tokenhub", b"creator"
    osx = CDLL("/System/Library/Frameworks/Security.framework/Security")
    f = osx.SecKeychainFindGenericPassword
    f.argtypes = [c_void_p,c_uint32,c_char_p,c_uint32,c_char_p,c_void_p,c_void_p,c_void_p]
    f.restype = c_int32
    n, p = c_uint32(0), c_void_p()
    code = f(None, len(svc), svc, len(account), account,
             byref(n) if read else None, byref(p) if read else None, None)
    if code != 0:
        return None
    if not read:
        return True
    try:
        return string_at(p, n.value).decode("ascii")
    finally:
        osx.SecKeychainItemFreeContent(None, p)

class NoRedirect(HTTPRedirectHandler):
    # Do not replay authentication headers, image bytes or signed URLs on another host.
    def redirect_request(self, *args):
        raise StudioError("服务发生重定向，未转发请求")

def safe_result(url):
    try:
        parsed = urlsplit(url)
        ok = parsed.scheme == 'https' and not parsed.username and not parsed.password and (
            parsed.hostname or '').lower().endswith((
                '.myqcloud.com', '.tencentcos.cn', '.qcloudimg.com', '.tencentmaas.com',
                '.tencent-cloud.cn', '.tencentcloudapi.com', '.tencentcloud.com'
            )) and parsed.port in (None,443)
    except (ValueError, TypeError):
        ok = False
    if not ok:
        raise StudioError("返回文件域名或协议异常，未下载")
    return url

def decode_http_error(err):
    # Cloud response bodies may contain user input or signed results.
    code=err.code if type(err.code) is int and 100<=err.code<=599 else 0
    return StudioError(f"腾讯云 HTTP {code}")

class Transport:
    def __init__(self):
        self.key = keychain()
        if not self.key:
            raise StudioError("没有 TokenHub 凭据。请连接本机钥匙串或配置 TOKENHUB_API_KEY")
        self.net = build_opener(NoRedirect(), HTTPSHandler(context=ssl.create_default_context()))
    def call(self, endpoint, body):
        if endpoint not in ('submit','query'):
            raise StudioError("未知操作")
        req = Request(ORIGIN+endpoint,
                      data=json.dumps(body, ensure_ascii=False).encode('utf-8'),
                      headers={"Authorization":"Bearer "+self.key, "Content-Type":"application/json"})
        try:
            with self.net.open(req, timeout=90) as rsp:
                result = json.loads(rsp.read(2*1024*1024))
            if not isinstance(result,dict) or result.get('error'):
                raise StudioError("腾讯云未返回有效任务，请核对控制台任务记录")
            return result
        except HTTPError as err:
            raise decode_http_error(err) from None
        except (HTTPException, URLError, ValueError, OSError, RecursionError):
            raise StudioError("请求超时或响应无效，请核对任务记录，勿直接重复提交") from None
    def fetch(self, url):
        try:
            with self.net.open(Request(safe_result(url)), timeout=180) as rsp:
                data = rsp.read(MAX_SOURCE+1)
                if len(data)>MAX_SOURCE:
                    raise StudioError("单个返回文件超过 128 MiB，请转离线导入")
                return data
        except HTTPError as err:
            raise StudioError(f"下载返回 HTTP {err.code}，可再次查询原任务") from None
        except (HTTPException, URLError, ValueError, OSError, RecursionError):
            raise StudioError("下载中断，请再次查询原任务") from None

// SPDX-License-Identifier: MIT
// Old bookmarks may contain a build number. Keep the rest of the URL byte-for-byte.
if(location.protocol==='https:'||location.protocol==='http:'){
  const url=new URL(location.href);
  if(url.searchParams.has('v')){
    url.search=url.search.slice(1).split('&').filter(part=>!new URLSearchParams(part).has('v')).join('&');
    history.replaceState(history.state,'',url.href);
  }
}

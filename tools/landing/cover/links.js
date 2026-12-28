function campusLink(path,quality){
  const dest=new URL(path,location.href);
  const build=document.documentElement.dataset.build;
  if(quality==='clear')dest.searchParams.set('quality','clear');
  if(build)dest.searchParams.set('v',build);
  return dest;
}
function followCampusLink(){
  const h=location.hash;
  if(/^#[a-z0-9_.-]{1,64}$/i.test(h)&&h!=='#album'){
    const dest=campusLink('./play.html',new URLSearchParams(location.search).get('quality'));
    dest.hash=h;
    location.replace(dest.href);
  }
}
followCampusLink();
window.addEventListener('hashchange',followCampusLink);

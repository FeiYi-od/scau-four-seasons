function followCampusLink(){
  const h=location.hash;
  if(/^#[a-z0-9_.-]{1,64}$/i.test(h)&&h!=='#album'){
    const dest=new URL('./play.html',location.href);
    if(new URLSearchParams(location.search).get('quality')==='clear')dest.searchParams.set('quality','clear');
    dest.hash=h;
    location.replace(dest.href);
  }
}
followCampusLink();
window.addEventListener('hashchange',followCampusLink);

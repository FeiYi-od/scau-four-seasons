from pathlib import Path
src=Path('ui_qa.py').read_text().split(' testLayout()\n')[0]+"""
 testLayout()
 def press(k,delay=400):
  p.keyboard.press(k);p.wait_for_timeout(delay)
 def report(tag):
  print(tag,p.evaluate('''()=>[document.body.className,document.querySelector('#board').textContent,document.querySelector('#board').hidden,document.querySelector('#rideText').innerText,document.querySelector('#ridePanel').ariaLabel,document.querySelector('#world').getContext('webgl2').getError()]'''))
  shot(tag)
  assert not errors
 report('first')
 press('f',800);report('park')
 assert p.locator('#board').is_visible() and not p.locator('#rate').is_visible()
 press('f');report('mount')
 assert p.locator('#rate').is_visible()
 press('f')
 p.keyboard.down('s');p.wait_for_timeout(1300);p.keyboard.up('s');p.wait_for_timeout(400)
 report('far');assert p.locator('#board').is_hidden()
 press('g');report('recall');assert p.locator('#board').is_visible()
 press('f');assert p.locator('#rate').is_visible()
 p.locator('#atlas').click()
 p.locator('[data-bike=yellow]').click();p.wait_for_selector('#rate:visible')
 p.wait_for_timeout(1200)
 press('f');report('yellowpark')
 press('f');report('yellowride')
 assert '小黄' in p.locator('#ridePanel').get_attribute('aria-label')
 print('ok',mode)
 b.close()
server.shutdown()
"""
exec(compile(src,'fleet-ui','exec'))

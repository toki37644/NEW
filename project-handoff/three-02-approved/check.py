from pathlib import Path
proof = Path(__file__).resolve().parent
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader'])
 for touch in (False,True):
  pg=b.new_page(viewport=dict(width=390 if touch else 960,height=844 if touch else 700),device_scale_factor=.75,has_touch=touch,reduced_motion='reduce' if touch else 'no-preference')
  pg.on('pageerror',lambda e:print('PAGE ERROR',e,flush=True))
  pg.add_init_script('window.samples=0;addEventListener("treeframe",()=>samples++)');pg.goto('http://localhost:8272/frost/')
  pg.wait_for_function("glass.classList.contains('has-backdrop')",polling=100,timeout=120000)
  pg.screenshot(path=f'{proof}/start-{touch}.png',timeout=120000);rect=pg.locator('#glass').bounding_box()
  cd=pg.context.new_cdp_session(pg)
  def send(kind,x=.3,y=.5):
   xx=rect['x']+rect['width']*x; yy=rect['y']+rect['height']*y
   if touch:cd.send('Input.dispatchTouchEvent',{'type':{'down':'touchStart','up':'touchEnd','move':'touchMove'}[kind],'touchPoints':[] if kind=='up' else [{'x':xx,'y':yy}]})
   else:
    if kind!='up':pg.mouse.move(xx,yy)
    if kind=='down':pg.mouse.down()
    if kind=='up':pg.mouse.up()
  def alpha():return pg.eval_on_selector('#ice',"(c)=>[[.5,.5],[.1,.1]].map(([x,y])=>c.getContext('2d').getImageData(c.width*x,c.height*y,1,1).data[3])")
  def inside():return pg.evaluate("document.body.classList.contains('inside')")
  orig=alpha();send('down');send('move',.7);pg.wait_for_timeout(100);after=alpha()
  print('pixels',touch,orig,after,flush=True);assert after[0]<orig[0] and after[1]==orig[1],(orig,after)
  pg.screenshot(path=f'{proof}/wipe-{touch}.png',timeout=120000);send('move',.7,.38);send('move',.3,.38);pg.wait_for_timeout(1000);assert not inside()
  send('up');send('down');pg.wait_for_timeout(1000);assert not inside()
  pg.evaluate("""window.trace={};glass.addEventListener('pointerup',()=>trace.up=performance.now(),{once:true});new MutationObserver(()=>{if(document.body.classList.contains('inside'))trace.enter=performance.now()}).observe(document.body,{attributes:true,attributeFilter:['class']})""")
  send('up');pg.wait_for_function('!again.hidden',polling=100,timeout=120000)
  elapsed=pg.evaluate('trace.enter-trace.up');assert elapsed>=749
  pg.mouse.move(30,120);pg.mouse.down();pg.mouse.move(190,120);pg.mouse.up();pg.wait_for_timeout(400);pg.evaluate('again.click()');pg.wait_for_function("samples===2 && glass.classList.contains('has-backdrop')",polling=100,timeout=120000);assert not inside() and alpha()==orig
  assert pg.evaluate('document.activeElement===enter');pg.keyboard.press('Enter');pg.wait_for_function('!again.hidden',polling=100,timeout=120000);assert inside()
  print(touch,rect,orig,after,elapsed,flush=True);pg.close()

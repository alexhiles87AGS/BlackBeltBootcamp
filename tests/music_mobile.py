"""Simulated provider interactions, run from the mobile_v5 fixture only."""
from urllib.parse import parse_qs,urlparse

def test_music(page,click,snap):
 calls=[]
 def spotify(r):
  req=r.request
  u=urlparse(req.url)
  if req.method=='OPTIONS':
   r.fulfill(status=204,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization','Access-Control-Allow-Methods':'GET, PUT, POST'})
  elif u.path=='/authorize':
   args=parse_qs(u.query)
   assert args['client_id']==['mock-client'] and args['code_challenge_method']==['S256']
   r.fulfill(status=302,headers={'Location':args['redirect_uri'][0]+'?code=test&state='+args['state'][0]})
  elif u.path=='/api/token':
   assert 'code_verifier=' in req.post_data
   r.fulfill(json={'access_token':'fake-test-token','expires_in':3600,'refresh_token':'fake-refresh'})
  elif req.method=='GET':
   r.fulfill(json={'item':{'name':'Mock track','artists':[{'name':'Test'}]},'is_playing':not calls or calls[-1]!='pause'})
  else:
   calls.append(u.path.split('/')[-1])
   r.fulfill(status=204)
 page.context.route('https://accounts.spotify.com/**',spotify)
 page.context.route('https://api.spotify.com/**',spotify)
 page.route('**/.netlify/functions/music-token',lambda r:r.fulfill(json={'token':'test'}))
 page.route('https://js-cdn.music.apple.com/**',lambda r:r.fulfill(content_type='application/javascript',body="""
 window.actions=[]
 const p={authorize(){this.isAuthorized=true},unauthorize(){this.isAuthorized=false},api:{music:async()=>({data:{data:[{id:'p.test',attributes:{name:'Test list'}}]}})},
 setQueue(q){actions.push(q.playlist);this.nowPlayingItem={attributes:{name:'Apple mock',artistName:'Test'}}},
 play(){actions.push('play');this.isPlaying=true},pause(){actions.push('pause');this.isPlaying=false}}
 window.MusicKit={configure(){},getInstance:()=>p};document.dispatchEvent(new Event('musickitloaded'))
 """))
 def button(name):page.get_by_role('button',name=name,exact=True).click()
 button('Workout music')
 click('Spotify')
 click('Connect Spotify')
 page.locator('dialog a').wait_for()
 assert not calls
 button('Close music')
 snap('spotify')
 assert page.get_by_text('Complete set',exact=True).evaluate('(e)=>{const r=e.getBoundingClientRect();return r.bottom<=innerHeight && e.contains(document.elementFromPoint(r.left+r.width/2,r.bottom-3))}')
 button('Pause music')
 button('Resume music')
 button('Next track')
 button('Previous track')
 page.locator('.trainingControls [aria-label="Pause music"]:enabled').wait_for()
 assert calls==['pause','play','next','previous'],calls
 button('Workout music')
 click('Disconnect')
 click('Apple Music')
 click('Connect Apple Music')
 click('Authorise Apple Music')
 page.get_by_label('Library playlist').select_option('p.test')
 assert page.evaluate('actions')==[]
 click('Play playlist')
 page.get_by_text('Apple mock · Test').wait_for()
 assert page.evaluate('actions')==['p.test','play']
 page.set_viewport_size({'width':390,'height':844})
 snap('apple')
 click('Disconnect')
 button('Close music')
 assert 'fake-test-token' not in page.evaluate('JSON.stringify(localStorage)')
 page.set_viewport_size({'width':375,'height':667})
 print('Music passed')

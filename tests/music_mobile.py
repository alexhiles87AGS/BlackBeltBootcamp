def test_music(page,click,snap):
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
 click('Connect Apple Music')
 click('Authorise Apple Music')
 page.get_by_label('Library playlist').select_option('p.test')
 assert page.evaluate('actions')==[]
 click('Play playlist')
 page.get_by_text('Apple mock · Test').wait_for()
 assert page.evaluate('actions')==['p.test','play']
 page.set_viewport_size({'width':390,'height':844})
 snap('apple')
 button('Close music')
 page.set_viewport_size({'width':375,'height':667})
 snap('appleStrip')
 button('Workout music')
 click('Disconnect')
 button('Close music')
 assert 'fake-test-token' not in page.evaluate('JSON.stringify(localStorage)')
 page.set_viewport_size({'width':375,'height':667})
 print('Music passed')

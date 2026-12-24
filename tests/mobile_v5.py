from playwright.sync_api import sync_playwright
import os,time,datetime,json,uuid
from urllib.parse import urlparse
def uid():return str(uuid.uuid4())
u,a,s,p=uid(),uid(),uid(),uid()
user={'id':u,'email':'test@example.test','role':'authenticated','app_metadata':{},'user_metadata':{}}
ath={'id':a,'auth_user_id':u,'name':'Test Athlete','role':'athlete','email':user['email']}
db={'athlete_profiles':[ath],'user_profiles':[dict(ath,athlete_id=a)],'training_sessions':[dict(id=s,athlete_id=a,session_date=datetime.datetime.now(datetime.timezone.utc).date().isoformat(),title='Upper Body Strength',session_type='Home',status='planned',programme_id=p,start_time='17:00')],'exercises':[dict(exercise_id=str(i),name=name,equipment='barbell',target='chest') for i,name in enumerate(['bench press','incline press','floor press'])],'workout_programmes':[dict(id=p,name='Upper Body Strength')],'workout_programme_exercises':[dict(programme_id=p,exercise_id=str(i),exercise_name=name,planned_sets=3,planned_weight='35',planned_reps='10') for i,name in enumerate(['Bench press','Incline press'])]}
def route(r):
 req=r.request; path=urlparse(req.url).path;table=path.split('/')[-1]
 if req.method=='OPTIONS':r.fulfill(status=204);return
 data=user if path.startswith('/auth/') else db.get(table,[])
 if table=='bbb_pair':
  action=req.post_data_json['action']
  data=dict(joined=True,days=2,last=1,partner=3,previous=2) if action=='join' else None
  r.fulfill(content_type='application/json',body=json.dumps(data));return
 if '/rpc/' in path:data=dict(req.post_data_json['p_row'],sync_version=2)
 if table=='athlete_activity' and req.method=='POST':
  data=dict(req.post_data_json,author=u,created_at='2026-12-24');db[table]=[data]
 if isinstance(data,list) and 'auth_user_id=' in req.url:data=data[0]
 r.fulfill(json=data)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
 page=b.new_page(viewport={'width':375,'height':667},is_mobile=True,has_touch=True)
 page.on('pageerror',lambda e:print('ERROR',e))
 page.route('https://example.supabase.co/**',route)
 page.add_init_script("localStorage.setItem('sb-example-auth-token',JSON.stringify("+json.dumps(dict(access_token='test',refresh_token='test',expires_at=int(time.time())+3000,user=user,token_type='bearer'))+"))")
 page.set_default_timeout(12000)
 page.goto('http://127.0.0.1:5183')
 page.get_by_text('Start workout', exact=True).wait_for()
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 def snap(name):
  page.wait_for_timeout(400);page.screenshot(path='/tmp/'+name+'.png');assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),name;print(name,'pass')
 def click(t):page.get_by_text(t,exact=True).last.click()
 snap('home')
 click('Daily check-in');click('Low');click('Fair');click('Mild');click('Save check-in')
 page.get_by_text('Recovery focus',exact=True).wait_for()
 click('Recovery focus');page.get_by_role('group',name='energy').get_by_text('High').click()
 click('Good');click('None');click('Save check-in')
 page.get_by_text('Ready to train',exact=True).wait_for()
 click('Start workout');snap('run');assert page.locator('.logNow').evaluate("(e)=>{const r=e.getBoundingClientRect();return r.bottom<=innerHeight&&e.contains(document.elementFromPoint(r.x+40,r.y+22))}")
 if os.environ.get("SKIP_MUSIC")!="1":
  from music_mobile import test_music
  test_music(page,click,snap)
 page.locator('.logNow').click();page.wait_for_timeout(500);snap('set')
 click('Undo');page.wait_for_timeout(500)
 page.locator('.logNow').click();page.wait_for_timeout(400)
 page.context.set_offline(True);page.locator('.logNow').click();page.wait_for_timeout(400);page.get_by_text('Set 3 of 3').wait_for();page.context.set_offline(False);page.wait_for_timeout(700)
 page.reload();page.wait_for_timeout(1300);click('Resume workout');page.get_by_text('Set 3 of 3').wait_for()
 click('Finish workout');click('Just right');click('Save and finish') if not page.get_by_text('Finish with skipped exercises').count() else click('Finish with skipped exercises')
 snap('finish')
 page.context.grant_permissions(['clipboard-read','clipboard-write'])
 click('Copy for WHOOP')
 page.get_by_text('Copied. Paste into WHOOP.').wait_for()
 exported=page.evaluate('navigator.clipboard.readText()')
 assert exported.endswith('Bench Press\nSet 1 - 35 kg x 10 reps\nSet 2 - 35 kg x 10 reps'),exported
 assert 'Incline' not in exported
 click('Preview workout text')
 assert page.get_by_label('Workout text',exact=True).input_value()==exported
 snap('export')
 click('Back to Today')
 click('Progress')
 page.get_by_text('Days since training each muscle').wait_for()
 snap('report51')
 page.get_by_role('button',name='Chest Same day').click()
 page.get_by_text('Chest · Recently trained.',exact=False).wait_for()
 snap('recovery51')
 click('Family challenge · active days')
 page.get_by_placeholder('Partner’s invite code').wait_for()
 page.get_by_placeholder('Partner’s invite code').fill(uid())
 click('Join challenge')
 page.get_by_text('Partner · 3d').wait_for()
 snap('family51')
 click('Share weekly report')
 assert '2 sets' in page.get_by_label('Weekly report',exact=True).input_value()
 click('Export a workout for WHOOP')
 page.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined}); true")
 click('Copy for WHOOP')
 page.get_by_text('Use Copy on the selected text, then paste into WHOOP.').wait_for()
 assert page.get_by_label('Workout text',exact=True).input_value()==exported
 snap('history')
 page.evaluate("delete navigator.clipboard")
 click('Today')
 page.set_viewport_size({'width':390,'height':844});snap('large')
 click('Fight journal');click('Add entry or goal');page.get_by_placeholder('Title or technique').fill('Guard');click('Save journal');page.get_by_text('Guard',exact=True).wait_for();snap('journal')
 click('My gym');snap('gym')
 page.get_by_text('Home gym ·',exact=False).first.click();click('Cable attachments · 10/10')
 page.get_by_label('V-bar',exact=True).uncheck();snap('attachments')
 click('Today');click('My gym');page.get_by_text('Home gym ·',exact=False).first.click();click('Cable attachments · 9/10')
 page.get_by_label('V-bar',exact=True).check()
 page.get_by_label('Station',exact=True).select_option('Viking press')
 page.get_by_text('Viking press · landmine',exact=True).wait_for()
 page.get_by_label('Cable stack',exact=True).select_option('smithLeft')
 page.get_by_placeholder('Enter your machine’s values').fill('5,10')
 page.get_by_label('Cable stack',exact=True).select_option('multiExtended')
 assert page.get_by_placeholder('Enter your machine’s values').input_value()==''
 page.get_by_label('Cable stack',exact=True).select_option('smithLeft')
 assert page.get_by_placeholder('Enter your machine’s values').input_value()=='5,10'
 print('Inventory passed')
 for t in ['Profile','Fuel','Progress','Train','Today']:click(t);snap(t)
 click('Log attendance');page.wait_for_timeout(500);assert not errors,errors
 page.reload();page.wait_for_timeout(1400);click('Resume workout') if page.get_by_text('Resume workout',exact=True).count() else click('Start workout')
 page.locator('.exerciseChooser summary').click();page.locator('.exerciseQueue button').last.click()
 click('Set options')
 page.get_by_label('Swap exercise',exact=True).select_option('2')
 page.get_by_role('heading',name='Floor Press').wait_for()
 print('Substitution passed')
 assert not errors,errors
 db['athlete_profiles'].append(dict(ath,id=uid(),name='Sample athlete',auth_user_id=uid(),email='athlete@example.test'))
 ath['role']='admin';db['user_profiles'][0]['role']='admin'
 page.evaluate('localStorage.removeItem("bbb_account_'+u+':bbb_athletes")')
 page.reload()
 page.get_by_label('Open menu').click();page.locator('#app-drawer').get_by_text('Fight journal',exact=True).click()
 click('Add coach note or goal')
 page.get_by_placeholder('Message for athlete').fill('Check technique')
 click('Save coach');page.get_by_text('Check technique',exact=True).wait_for();snap('coach')
 click('Train');click('Builder')
 page.route("https://i.ytimg.com/**",lambda r:r.abort())
 page.route('https://www.youtube-nocookie.com/**',lambda r:r.fulfill(body='<p>Mock embedded player</p>',content_type='text/html'))
 station=page.get_by_label('Station or attachment',exact=True)
 station.select_option('triceps rope')
 page.get_by_label('Search builder exercises').fill('rope hammer')
 page.get_by_role('button',name='Preview',exact=True).first.click()
 page.locator('iframe[title*="demonstration"]').wait_for()
 snap('linkedDemo')
 page.get_by_label('Close exercise preview').click()
 click('Reset discovery')
 page.get_by_label('Search builder exercises').fill('cable external rotation')
 page.get_by_role('button',name='Preview',exact=True).first.click()
 page.locator('.previewMedia video').wait_for()
 snap('localDemo')
 click('Similar exercises')
 page.get_by_text('Reset discovery',exact=False).last.click()
 page.get_by_label('Training goal',exact=True).select_option('Fight conditioning')
 page.get_by_label('Training history',exact=True).select_option('never')
 page.get_by_label('Search builder exercises').fill('jab')
 page.get_by_text('Bag Round – Jab And Reset',exact=False).first.wait_for()
 snap('combat')
 click('Reset discovery')
 page.get_by_label('Search builder exercises').fill('')
 click('AI workout builder')
 page.get_by_label('Describe your workout').fill('Build me a chest workout using the equipment in my home gym')
 click('Build my workout');page.get_by_text('Review & edit workout',exact=True).wait_for();snap('prompt')
 click('Review & edit workout');snap('generated');click('Find exercises');click('Draft a training week');click('Local draft')
 page.once('dialog',lambda dialog:dialog.accept());click('Review Monday');snap('week')
 assert not errors,errors
 b.close()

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
 if table=='training-assistant':
  body=req.post_data_json
  assert set(body)=={'mode','items','prompt'}
  r.fulfill(json={'result':list(range(len(body['items'])))})
  return
 if table=='bbb_pair':
  action=req.post_data_json['action']
  data=dict(joined=True,days=2,last=1,partner=3,previous=2) if action=='join' else None
  r.fulfill(content_type='application/json',body=json.dumps(data));return
 if '/rpc/' in path:data=dict(req.post_data_json.get('p_row') or req.post_data_json['p_programme'],sync_version=2)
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
 page.add_init_script("window.bootcamp53=true;window.mock=[];window.webkit={messageHandlers:{bootcamp:{postMessage:m=>mock.push(m)}}}");page.goto('http://127.0.0.1:5194')
 page.get_by_text('Start workout', exact=True).wait_for()
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 def snap(name):
  page.wait_for_timeout(400);page.screenshot(path='/tmp/'+name+'.png');assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),name;print(name,'pass')
 def click(t):page.get_by_text(t,exact=True).last.click()
 def go(name):
  page.get_by_label("Open menu").click()
  page.locator('#app-drawer').get_by_text(name,exact=True).click()
  page.wait_for_timeout(350)

 for w,h in [(320,667),(375,667),(1280,900),(390,844)]:
  page.set_viewport_size(dict(width=w,height=h))
  snap('today'+str(w))
 click('Start workout');snap('lift')
 for w,h in [(320,667),(375,667),(1280,900),(390,844)]:
  page.set_viewport_size(dict(width=w,height=h))
  snap('lift'+str(w))
  assert page.locator('.logNow').evaluate('e=>{const r=e.getBoundingClientRect();return r.bottom<=innerHeight&&e.contains(document.elementFromPoint(r.x+30,r.y+18))}')
 start=page.locator('.logNow').bounding_box()['y']
 page.locator('#set-reps').fill('0')
 click('Log set 1')
 assert page.locator('#set-error').is_visible()
 page.locator('#set-reps').fill('9')
 page.on('dialog',lambda d:d.accept())
 click('Set options');click('Finish exercise without logging remaining sets')
 click('Undo finish')
 assert page.locator('#set-reps').input_value()=='9'
 click('Set options')
 page.locator('#set-reps').fill('10')
 click('Log set 1');page.wait_for_timeout(600);snap('rest')
 assert abs(page.locator('.logNow').bounding_box()['y']-start)<2
 click('Finish workout');snap('review')
 click('Finish with skipped exercises')
 page.get_by_text('View progress',exact=True).first.wait_for()
 snap('result')
 click('View progress');page.locator('.liftFocus').wait_for();snap('stats')
 click('Today');snap('partial')
 assert page.get_by_text('1 partial · 1 of 6 sets logged',exact=True).count()==1
 day=page.locator('.days5 button:not(.now)').first
 label=day.get_attribute('aria-label').split(',')[0]
 day.click()
 page.wait_for_timeout(600)
 assert label in page.locator('body').inner_text(),label
 assert not errors,errors
 print('PASS training review, partial session, selected date and fixed dock')

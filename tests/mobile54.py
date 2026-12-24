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
 if '/rpc/' in path:writes.append(req.post_data_json);data=dict(req.post_data_json.get('p_row') or req.post_data_json['p_programme'],sync_version=2)
 if table=='athlete_activity' and req.method=='POST':
  data=dict(req.post_data_json,author=u,created_at='2026-12-24');db[table]=[data]
 if isinstance(data,list) and 'auth_user_id=' in req.url:data=data[0]
 r.fulfill(json=data)
other=uid()
db['athlete_profiles'].append(dict(ath,id=other,name='Second athlete',auth_user_id=uid(),email='second@example.test'))
ath['role']='admin'
db['user_profiles'][0]['role']='admin'
writes=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
 page=b.new_page(viewport={'width':375,'height':667},is_mobile=True,has_touch=True)
 page.on('pageerror',lambda e:print('ERROR',e))
 page.route('https://example.supabase.co/**',route)
 page.add_init_script("localStorage.setItem('sb-example-auth-token',JSON.stringify("+json.dumps(dict(access_token='test',refresh_token='test',expires_at=int(time.time())+3000,user=user,token_type='bearer'))+"))")
 page.set_default_timeout(12000)
 page.add_init_script("window.bootcamp53=true;window.mock=[];window.webkit={messageHandlers:{bootcamp:{postMessage:m=>mock.push(m)}}}");page.goto('http://127.0.0.1:5194')
 page.get_by_text('My training',exact=True).wait_for()
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 def snap(name):
  page.wait_for_timeout(400);page.screenshot(path='/tmp/'+name+'.png');assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),name;print(name,'pass')
 def click(t):page.get_by_text(t,exact=True).last.click()
 def go(name):
  page.get_by_label("Open menu").click()
  page.locator('#app-drawer').get_by_text(name,exact=True).click()
  page.wait_for_timeout(350)
 snap('mine54')
 click('Coaching')
 page.reload()
 page.locator('.coachLead').wait_for()
 page.locator('.coachLead select').select_option(other)
 snap('coach54')
 click('Assign session')
 assert page.get_by_label('Assign To Profile').input_value()==other
 snap('assign54')
 click('Assign to Second athlete')
 page.get_by_text('has been pushed',exact=False).wait_for()
 assert page.get_by_text('Assign to Second athlete',exact=True).is_disabled()
 assert writes[-1]['p_row']['athlete_id']==other
 page.get_by_label('Session Time').fill('19:00')
 assert not page.get_by_text('has been pushed',exact=False).count()
 click('Review')
 assert all(x.input_value()==other for x in page.get_by_label('View Athlete').all())
 page.get_by_label('Go home').first.click()
 click('Assign week')
 assert page.get_by_label('Assign week to').input_value()==other
 click('Local draft')
 click('Review Monday')
 page.locator('.dayEditor input').first.fill('4')
 click('Done · Monday')
 page.locator('.workspaceTabs button').last.click()
 page.locator('.workspaceTabs button').first.click()
 click('Review Monday')
 assert page.locator('.dayEditor input').first.input_value()=='4'
 click('Done · Monday')
 page.on('dialog',lambda d:d.accept())
 click('Assign schedule to Second athlete')
 page.get_by_text('occupied slots skipped',exact=False).wait_for()
 assert all(x['p_row']['athlete_id']==other for x in writes if 'p_row' in x)
 assert any(x.get('p_exercises',[{}])[0].get('planned_sets')==4 for x in writes)
 page.get_by_label('Go home').first.click()
 for w in [320,390,402]:
  page.set_viewport_size(dict(width=w,height=844))
  page.evaluate("document.documentElement.style.fontSize='120%'")
  snap('coach'+str(w))
 assert not errors,errors
 print('PASS coach handoff, assignment, duplicate prevention, edited weekly plan')

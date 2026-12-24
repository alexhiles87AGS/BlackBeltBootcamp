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
 page.add_init_script("window.bootcamp53=true;window.mock=[];window.webkit={messageHandlers:{bootcamp:{postMessage:m=>mock.push(m)}}}");page.goto('http://127.0.0.1:5193')
 page.get_by_text('Start workout', exact=True).wait_for()
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 def snap(name):
  page.wait_for_timeout(400);page.screenshot(path='/tmp/'+name+'.png');assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),name;print(name,'pass')
 def click(t):page.get_by_text(t,exact=True).last.click()
 def go(name):
  page.get_by_label("Open menu").click()
  page.locator('#app-drawer').get_by_text(name,exact=True).click()
  page.wait_for_timeout(350)
 go('Training Calendar')
 click('Add Session')
 for width in (320,375,402,540,768):
  page.set_viewport_size({'width':width,'height':800})
  snap('calendar'+str(width))
  assert page.locator('.calendarForm').first.evaluate("""e=>{let [a,b]=[...e.querySelectorAll("input")].map(x=>x.getBoundingClientRect());return (a.bottom<=b.top||a.right<=b.left)&&Math.max(a.right,b.right)<=innerWidth}""")
 page.set_viewport_size({'width':375,'height':740})
 go('Gym & assistant')
 assert not page.get_by_text('Home gym ·',exact=False).first.locator('..').evaluate('e=>e.open')
 page.get_by_label('Bar kg').fill('20')
 page.get_by_label('Plates & bumpers',exact=False).last.fill('20,10,5')
 click('Save plate setup')
 page.get_by_text('Saved for this account',exact=False).wait_for()
 page.get_by_label('Ask about training').fill('chest')
 click('Find exercises with AI')
 page.get_by_text('AI matches',exact=False).wait_for()
 go('BJJ study room')
 click('Timing a pin escape');page.get_by_text('Mark reviewed',exact=True).first.click()
 snap('bjj53')
 go('Gym & assistant')
 assert page.get_by_label('Bar kg').input_value()=='20'
 go('Exercise Library')
 page.get_by_label('Sort exercises').select_option('za')
 click('Recently added');snap('recent53')
 go('Workout Builder')
 click('AI workout builder')
 page.get_by_label('Describe your workout').fill('chest, 1 exercise')
 click('Build my workout')
 page.get_by_text('AI-ranked draft',exact=False).wait_for()
 page.locator('.prompt5 button[aria-label^="Swap "]').first.click()
 page.get_by_text('Swapped ',exact=False).wait_for()
 click('Draft a training week');click('Local draft')
 page.get_by_text('Review Monday',exact=True).wait_for()
 snap('week53')
 page.on('dialog',lambda d:d.accept())
 page.get_by_label('Repeat',exact=False).first.select_option('2')
 click('Add full schedule to my calendar')
 page.get_by_text('8 sessions added',exact=False).wait_for()
 click('Add full schedule to my calendar')
 page.get_by_text('8 occupied slots skipped',exact=False).wait_for()
 print("Full schedule and safe repeat passed")
 click('Draft a training week')
 page.locator('button[aria-label^="Add "]').first.click()
 page.get_by_label('Show selected exercises').click()
 snap('dock53')
 assert page.locator('.builderDock li').count()==1
 page.evaluate("window.dispatchEvent(new CustomEvent('phone51',{detail:{shortcut:'scan'}}))")
 page.wait_for_function('document.querySelector("#scan53")?.open')
 snap('scan53')
 page.evaluate("window.dispatchEvent(new CustomEvent('phone51',{detail:{shortcut:'water'}}))")
 page.locator('#water53').wait_for()
 page.evaluate("window.dispatchEvent(new CustomEvent('phone51',{detail:{shortcut:'run'}}))")
 click('Open run tracker')
 assert page.evaluate('mock.some(m=>m.run53)')
 page.get_by_label('Open profile').first.click()
 click('Home Screen widget')
 click('WHOOP cycle steps · Off')
 page.evaluate("window.dispatchEvent(new CustomEvent('steps53',{detail:{steps:8765}}))")
 assert page.evaluate('mock.some(m=>m.steps===8765)')
 assert not errors,errors

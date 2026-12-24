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
 page.evaluate("""()=>{window.bootcamp52=true; window.mock=[];window.webkit={messageHandlers:{bootcamp:{postMessage:m=>mock.push(m)}}}}""")
 page.get_by_label('Open profile').first.click()
 page.get_by_text('Connected devices',exact=True).wait_for()
 click('WHOOP');click('Apple Watch')
 page.get_by_placeholder("Enter bpm").fill('185')
 page.get_by_text('Keep the last',exact=False).click()
 snap('devices52')
 page.get_by_label("Go home").first.click()
 click('Start workout')
 page.get_by_text('Start live tracking',exact=False).click()
 def send(data):
  page.evaluate("""d=>{let key=mock.find(x=>x.sensor==='start').key;window.dispatchEvent(new CustomEvent('sensor52',{detail:{key,at:Date.now(), ...d}}))}""",data)
 send(dict(device='sensor-1234',name='WHOOP MG',ble='Choose your WHOOP below.'))
 page.get_by_text('WHOOP MG · 1234').click()
 send(dict(hr=141,source='whoop',ble='Connected'))
 send(dict(hr=130,kcal=32,source='watch',watch='Recording on Watch'))
 assert '141' in page.locator('.session52').inner_text()
 assert '32' in page.locator('.session52').inner_text()
 snap('live52')
 assert page.get_by_text("Complete set",exact=True).evaluate("(e)=>{const r=e.getBoundingClientRect();return r.bottom<=innerHeight&&e.contains(document.elementFromPoint(r.x+40,r.y+22))}")
 click('Complete set');page.wait_for_timeout(650)
 send(dict(hr=148,source='whoop'))
 click('Finish workout')
 assert page.locator('.trainingControls').count()==0
 page.locator('.finishReview select').select_option('7')
 page.locator('.finishReview textarea').fill('Keep this note')
 click('Just right')
 assert page.locator('.finishReview select').input_value()=='7'
 assert page.locator('.finishReview textarea').input_value()=='Keep this note'
 for w in [320,390,402]:
  page.set_viewport_size(dict(width=w,height=667))
  page.evaluate("document.documentElement.style.fontSize='120%'")
  snap('finish'+str(w))
  assert page.get_by_text('Finish with skipped exercises',exact=True).evaluate("(e)=>{let r=e.getBoundingClientRect();return r.bottom<=innerHeight&&e.contains(document.elementFromPoint(r.x+30,r.y+18))}")
 click('Finish with skipped exercises')
 page.get_by_text('Session recorded').wait_for()
 assert page.get_by_text('Export to Apple Health').count()==0
 assert page.evaluate("mock.some(x=>x.sensor==='stop')")
 snap('report52')
 assert not errors,errors
 print('PASS live device flow')

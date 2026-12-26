// Test the team credential against Apple's read-only Apps endpoint. No account data in logs.
import { createPrivateKey, sign } from 'node:crypto'
import { writeFileSync } from 'node:fs'
const stop = reason => { console.error('Apple signing check: '+reason);process.exit(1) }
const env = process.env
const kid=env.ASC_KEY_ID?.trim(),iss=env.ASC_ISSUER_ID?.trim(),team=env.APPLE_TEAM_ID?.trim()
if(!/^[A-Z0-9]{10}$/.test(kid||''))stop('Check ASC_KEY_ID in testflight.')
if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(iss||''))stop('Check ASC_ISSUER_ID in testflight.')
if(!/^[A-Z0-9]{10}$/.test(team||''))stop('Check APPLE_TEAM_ID in testflight.')
const pem=env.ASC_PRIVATE_KEY?.replace(/\\n/g,'\n').trim()
if(!pem?.startsWith('-----BEGIN PRIVATE KEY-----')||!pem.endsWith('-----END PRIVATE KEY-----'))stop('Paste the entire Apple .p8 including both boundary lines into ASC_PRIVATE_KEY.')
let key
try {key=createPrivateKey(pem)}catch{stop('ASC_PRIVATE_KEY could not be read as an Apple private key.')}
if(key.asymmetricKeyDetails?.namedCurve!=='prime256v1')stop('Expected an Apple P-256 key.')
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
function bearer(){
const now=Math.floor(Date.now()/1000)
const payload=encode({alg:'ES256',kid,typ:'JWT'})+'.'+encode({iss,iat:now-10,exp:now+180,aud:'appstoreconnect-v1'})
const token=payload+'.'+sign('sha256',Buffer.from(payload),{key,dsaEncoding:'ieee-p1363'}).toString('base64url')
return token
}
const token=bearer()
let response
try{
 response=await fetch('https://api.appstoreconnect.apple.com/v1/apps?filter%5BbundleId%5D=uk.bootcamp.athlete&limit=1',{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(30000)})
}catch{stop('App Store Connect API unavailable.')}
if(response.status===401)stop('Apple rejected the team key, key ID and issuer combination (401). Verify all three in the testflight environment.')
if(response.status===403)stop('Apple denied access. Check API permissions and pending Apple agreements (403).')
if(!response.ok)stop('App Store Connect returned HTTP '+response.status)
const app=(await response.json()).data?.[0]
if(!app)stop('The authenticated account cannot see this app.')
console.log('Apple authenticated this key and returned the expected app.')
if(process.argv[2])writeFileSync(process.argv[2],key.export({format:'pem',type:'pkcs8'}),{mode:0o600,flag:'wx'})

// Read-only follow-up. Never retry the upload itself.
if (env.CHECK_TESTFLIGHT === 'yes' && /^[0-9]+$/.test(env.GITHUB_RUN_NUMBER)) {
 const number=env.GITHUB_RUN_NUMBER
 const get=async path=>{
   const r=await fetch('https://api.appstoreconnect.apple.com/v1/'+path,{headers:{Authorization:'Bearer '+bearer()},redirect:'error',signal:AbortSignal.timeout(15000)})
   if(!r.ok) throw new Error('HTTP '+r.status)
   return (await r.json()).data
 }
 for(let attempt=0;attempt<24;attempt++){
   try{
     const builds=await get('builds?filter[app]='+encodeURIComponent(app.id)+'&filter[version]='+number+'&limit=5')
     const build=builds.find(x=>x.attributes.version===number)
     if(build){
       const status=build.attributes.processingState
       console.log('TestFlight build',number,'processing',status)
       if(status==='VALID'){
         const beta=await get('builds/'+encodeURIComponent(build.id)+'/buildBetaDetail')
         console.log('TestFlight internal',beta.attributes.internalBuildState,'external',beta.attributes.externalBuildState)
         if(beta.attributes.internalBuildState!=='PROCESSING')break
       }
       if(['INVALID','FAILED'].includes(status))process.exit(1)
     }
   }catch(error){console.warn('Unable to confirm processing:',error.message);if(attempt>=3)break}
   if(attempt<23)await new Promise(done=>setTimeout(done,20000))
 }
}

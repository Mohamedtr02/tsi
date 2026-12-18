import assert from 'node:assert/strict'
import {POST} from './app/api/request/route.ts'
let handler,created=0,mode=false
Object.assign(process.env,{TSI_DISPATCH_SECRET:'mockproof',NEXT_PUBLIC_SUPABASE_URL:'https://vimtkiflsjocrqfquhvt.supabase.co',NEXT_PUBLIC_SUPABASE_ANON_KEY:'test'})
global.Deno={serve:f=>handler=f,env:{get:s=>s==='SUPABASE_URL'?'https://auth.invalid':'mock'}}
await import('./signup.ts')
global.fetch=async (url,init)=>{
if(url.endsWith('tsi-signup'))return handler(new Request(url,init))
const x=JSON.parse(init.body)
if(url.endsWith('tsi_allow_signup'))return Response.json(!mode&&x.proof==='mockproof'&&x.origin_hash.length===64)
assert(url.endsWith('/admin/users'))
assert.equal(x.app_metadata.tsi_unverified,true)
assert.equal(x.user_metadata.password,undefined)
assert.equal(x.user_metadata.privilege,undefined)
assert.equal(x.email_confirm,true)
created++
return Response.json({})
}
const send=password=>POST(new Request('https://test.invalid',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'trial@example.invalid',password,accepted:true,body:'Nom Test',bio:'TSI 1',promo:2024,privilege:'Super'})}))
assert.equal((await send('short')).status,400)
assert.equal((await send('mock-password-12')).status,204)
mode=true
assert.equal((await send('mock-password-12')).status,429)
assert.equal(created,1)
console.log('Route et fonction OK')

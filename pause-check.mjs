import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']})
try{
const p=await b.newPage({ignoreHTTPSErrors:true,serviceWorkers:'block',viewport:{width:390,height:844}})
p.setDefaultTimeout(30000)
let count=0,auth=0,regs=0
const email='test@example.invalid',password='fake-password-345'
await p.route('**/api/request',async r=>{
 assert.equal(r.request().postDataJSON().password,password); count++
 await r.fulfill({status:204})
})
await p.route('**/rest/v1/rpc/**',async r=>{
 if(r.request().url().endsWith('tsi_otp_required'))return r.fulfill({json:false})
 assert.equal(r.request().postDataJSON().p.op,'register');regs++
 await r.fulfill({json:{state:'En attente'}})
})
await p.route('**/auth/v1/**',async r=>{
 if(r.request().url().includes("logout"))return r.fulfill({status:204})
 assert(r.request().url().includes('token?grant_type=password'))
 assert.equal(r.request().postDataJSON().password,password)
 auth++
 await r.fulfill({json:{access_token:'test',refresh_token:'mock',expires_in:3600,token_type:'bearer',user:{id:'00000000-0000-4000-8000-000000000001',email,user_metadata:{accepted:true,body:'Essai TSI',promo:'2025',bio:'TSI 1'}}}})
})
const home=process.argv[2]||'http://127.0.0.1:3035'
await p.goto(home)
assert.equal(await p.getByText('J’ai un code').count(),0)
await p.getByText('Inscription',{exact:true}).click()
for(const [k,v] of Object.entries({email:'test@example.invalid',prenom:'Essai',nom:'TSI',promo:'2025',password:'fake-password-345',confirm:'fake-password-345'})) await p.locator('[name="'+k+'"]').fill(v)
for(const l of await p.locator('input[type=checkbox]').all())await l.check()
const submit=p.getByText('Demander mon accès',{exact:true})
await submit.click()
const pending=p.getByText(/Un administrateur doit encore/)
await pending.waitFor()
await p.getByText('Déconnexion',{exact:true}).click()
await p.locator('[name=email]').fill(email)
await p.locator('[name=password]').fill(password)
await p.getByText('Se connecter',{exact:true}).click()
await pending.waitFor()
assert.equal(auth,2);assert.equal(count,1);assert.equal(regs,2)
console.log('Inscription, attente, reconnexion OK')
}finally{await b.close()}

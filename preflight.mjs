import {sender} from './brevo.mjs'
if(process.env.VERCEL_ENV==='production'){
 const result=await sender(process.env.BREVO_API_KEY,process.env.BREVO_SENDER).catch(()=>({status:'network_error'}))
 console.log('TSI sender validation', result.status)
}

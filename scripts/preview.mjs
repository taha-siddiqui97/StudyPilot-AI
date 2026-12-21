import './build.mjs'
import http from 'node:http'
import {Readable} from 'node:stream'
import worker from '../dist/server/index.js'
const port=Number(process.env.PORT||3000)
const host=process.env.SITES_MANAGED_LINUX_CONTAINER==='1'?'0.0.0.0':'127.0.0.1'
http.createServer(async (req,res)=>{
 try{
  const init={method:req.method,headers:req.headers}
  if(!['GET','HEAD'].includes(req.method))Object.assign(init,{body:Readable.toWeb(req),duplex:'half'})
  const request=new Request('http://'+req.headers.host+req.url,init)
  const response=await worker.fetch(request,host==='127.0.0.1'?{GROQ_API_KEY:process.env.GROQ_API_KEY}:{})
  res.writeHead(response.status,Object.fromEntries(response.headers))
  res.end(Buffer.from(await response.arrayBuffer()))
 }catch{res.writeHead(500);res.end()}
}).listen(port,host,()=>console.log('StudyPilot listening on port '+port))

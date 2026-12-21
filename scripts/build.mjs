import {readFileSync as read,writeFileSync as write,mkdirSync,existsSync,copyFileSync} from 'node:fs'
const paths=['index.html','style.css','app.mjs','icons.mjs','agents.mjs','engine.mjs','prompts.mjs','cloud.mjs',
 ...['DMSans_400Regular.ttf','DMSans_700Bold.ttf','FONT-LICENSE.txt','ICONS-LICENSE.txt','PDF-LICENSE.txt','pdf.min.mjs','pdf.worker.min.mjs'].map(x=>'vendor/'+x)]
const mime={html:'text/html; charset=utf-8',css:'text/css',mjs:'text/javascript',ttf:'font/ttf',txt:'text/plain'}
const files=Object.fromEntries(paths.map(p=>['/'+p,[mime[p.split('.').at(-1)],read('public/'+p).toString('base64')]]))
const inline=path=>read(path,'utf8').replace(/^import .*$/gm,'').replace(/^export (?!default )/gm,'')
const worker=['public/prompts.mjs','public/cloud.mjs','worker/index.mjs'].map(inline).join('\n')
mkdirSync('dist/server',{recursive:true})
write('dist/server/index.js','const assets='+JSON.stringify(files)+'\n'+worker)
mkdirSync('dist/.openai',{recursive:true})
if(existsSync('.openai/hosting.json'))copyFileSync('.openai/hosting.json','dist/.openai/hosting.json')
else write('dist/.openai/hosting.json','{}')

import net from 'node:net';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
const nonce=randomBytes(32).toString('hex');
const server=net.createServer(socket=>{
 let raw='';
 socket.setEncoding('utf8');
 socket.on('data',chunk=>{
  raw+=chunk;if(raw.length>65536){socket.destroy();return}
  if(!raw.includes('\n'))return;
  let request;try{request=JSON.parse(raw.split('\n')[0])}catch{socket.destroy();return}
  if(request.nonce!==nonce){socket.destroy();return}
  socket.end('accepted');server.close();clearTimeout(timer);
  const child=spawn(process.execPath,['C:/Users/user/.codex/plugins/cache/openai-curated-remote/sites/1.2.5/scripts/site-workflow.mjs','--project-id','appgprj_6b1a5281d7e481919989f46b3a8aa98c'],{cwd:process.cwd(),stdio:['pipe','inherit','inherit'],windowsHide:true});
  child.stdin.end(JSON.stringify({credential:request.credential,commands:[],...(request.mode==='open'?{}:{archivePath:'C:/Users/user/gemini-friends-chat/outputs/gemini-chat.tar.gz'}),...(request.source?{source:request.source}:{})})+'\n');
  child.on('exit',code=>process.exit(code||0));
 });
});
const timer=setTimeout(()=>{server.close();process.exit(1)},300000);
server.listen(0,'127.0.0.1',()=>console.log(JSON.stringify({port:server.address().port,nonce})));

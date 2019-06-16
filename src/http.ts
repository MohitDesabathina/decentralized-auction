import {createServer} from "node:http";
import {readFileSync} from "node:fs";
import type {AddressInfo} from "node:net";
import {openLab} from "./lab.ts";

export async function launch(path:string,port=8751){
  const lab=await openLab(path);
  const server=createServer(async(req,res)=>{
    const reply=(code:number,value:unknown)=>{
      res.writeHead(code,{"Content-Type":"application/json"});
      res.end(JSON.stringify(value));
    };
    res.setHeader("Cache-Control","no-store");
    res.setHeader("Content-Security-Policy","default-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Referrer-Policy","no-referrer");
    try{
      const host="127.0.0.1:"+req.socket.localPort;
      if(req.headers.host!==host || (req.headers.origin && req.headers.origin!=="http://"+host))
        return reply(403,{error:"Use the local auction address."});
      const url=req.url;
      if(req.method==="GET" && (url==="/" || url==="/style.css" || url==="/app.js")){
        const [path,type]=url==="/"?["ui/index.html","text/html"]:url==="/style.css"?["ui/style.css","text/css"]:[".runtime/app.js","text/javascript"];
        const bytes=readFileSync(path);
        res.writeHead(200,{"Content-Type":type+"; charset=utf-8"});
        return res.end(bytes);
      }
      if(req.method!=="POST" || (url!=="/state" && url!=="/action"))return reply(404,{error:"Unknown operation."});
      if(req.headers["x-auction"]!=="local")return reply(403,{error:"Missing intent."});
      if(req.headers["content-type"]!=="application/json")return reply(415,{error:"Expected JSON."});
      const data:Buffer[]=[];
      let length=0;
      for await(const chunk of req){
        length+=chunk.length;
        if(length>2048)return reply(413,{error:"Request too large."});
        data.push(chunk);
      }
      let input;
      try{input=JSON.parse(Buffer.concat(data).toString());}
      catch{return reply(400,{error:"Malformed request."});}
      if(url==="/state")return reply(200,await lab.state());
      if(!input || typeof input!=="object" || Object.keys(input).length!==2)
        return reply(422,{error:"Invalid command."});
      try{
        const receipt=await lab.write(input.request,input.action);
        return reply(200,receipt);
      }catch(error){
        if(error instanceof Error && (error.message.includes("reverted") || error.message==="Invalid action or ledger"))
          return reply(409,{error:"Action rejected. Check the phase, minimum bid and available credit."});
        throw error;
      }
    }catch{reply(503,{error:"Local ledger unavailable. Retry the same action."});}
  });
  server.headersTimeout=8000;
  server.requestTimeout=10000;
  try{
    await new Promise<void>((ok,fail)=>{
      server.once("error",fail);
      server.listen(port,"127.0.0.1",()=>{server.off("error",fail);ok();});
    });
  }catch(error){await lab.close();throw error;}
  return {url:"http://127.0.0.1:"+(server.address() as AddressInfo).port,async close(){
    await new Promise<void>(resolve=>server.close(()=>resolve()));
    await lab.close();
  }};
}

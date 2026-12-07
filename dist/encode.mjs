import {pipeline,env} from './vendor/transformers.mjs';
env.allowRemoteModels=false;
env.localModelPath=new URL('./models/',import.meta.url).href;
env.backends.onnx.wasm.wasmPaths=new URL('./vendor/',import.meta.url).href;
env.backends.onnx.wasm.numThreads=1;
let ready;
self.onmessage=async({data})=>{
 try{
 ready??=pipeline('feature-extraction','minilm',{quantized:true});
 const model=await ready, vectors=[];
 for(let i=0;i<data.texts.length;i+=8){
 const out=await model(data.texts.slice(i,i+8),{pooling:'mean',normalize:true});
 vectors.push(...out.tolist());self.postMessage({id:data.id,progress:Math.min(i+8,data.texts.length)});
 }
 self.postMessage({id:data.id,vectors});
 }catch(e){ready=null;self.postMessage({id:data.id,error:String(e.message||e)})}
};

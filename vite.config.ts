import {defineConfig, type Plugin} from 'vite';
import react from '@vitejs/plugin-react';
import {readFileSync} from 'node:fs';

// Keep the font and woven belt local and serve identical bytes in development and production.
function trainingAssets(): Plugin {
  const files = ['oswald-bold.woff','belt-weave.webp'].map(name=>({
    name, data:Buffer.from(readFileSync('design/'+name+'.b64','utf8'),'base64')
  }));
  return {
    name:'training-assets',
    configureServer(server){
      for(const {name,data} of files) server.middlewares.use('/'+name,(_req,res)=>{
        res.setHeader('Content-Type',name.endsWith('.woff')?'font/woff':'image/webp');
        res.end(data);
      });
    },
    generateBundle(){
      for(const {name,data} of files) this.emitFile({type:'asset',fileName:name,source:data});
    }
  };
}
export default defineConfig({ plugins: [react(),trainingAssets()] });

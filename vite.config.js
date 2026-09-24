import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {readFileSync} from 'node:fs';
export default defineConfig({plugins:[react()],server:{host:'127.0.0.1',...(process.env.TLS_CERT&&process.env.TLS_KEY?{https:{cert:readFileSync(process.env.TLS_CERT),key:readFileSync(process.env.TLS_KEY)}}:{}),proxy:{'/api':{target:process.env.API_TARGET||'https://localhost:3443',changeOrigin:false}}}});

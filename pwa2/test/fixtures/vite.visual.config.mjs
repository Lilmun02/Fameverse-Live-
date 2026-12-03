import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';
const fixture=name=>fileURLToPath(new URL('./'+name,import.meta.url));
export default defineConfig({
  root:fileURLToPath(new URL('../../',import.meta.url)),
  resolve:{alias:[
    {find:/^@stream-io\/video-react-sdk$/,replacement:fixture('stream-mock.jsx')},
    {find:/^\.\/use-cohost\.jsx$/,replacement:fixture('cohost-mock.jsx')},
  ]},
  server:{host:'127.0.0.1',port:0,strictPort:false},
});

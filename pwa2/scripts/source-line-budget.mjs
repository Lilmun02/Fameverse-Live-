import {readdir,readFile} from 'node:fs/promises';
import {extname,join,relative,sep} from 'node:path';

const extensions=new Set(['.js','.jsx','.mjs','.cjs','.ts','.tsx','.css','.html','.sql','.json','.md','.webmanifest']);
export function sourceLineCount(text){
  if(!text)return 0;
  const lines=text.split(/\r?\n/);
  return lines.length-(text.endsWith('\n')?1:0);
}
export async function inspectSourceBudget(root,directories){
  const files=[];
  async function walk(directory){
    for(const entry of await readdir(directory,{withFileTypes:true})){
      const path=join(directory,entry.name);
      if(entry.isDirectory())await walk(path);
      else if(entry.isFile()&&extensions.has(extname(entry.name))){
        files.push({path:relative(root,path).split(sep).join('/'),lines:sourceLineCount(await readFile(path,'utf8'))});
      }
    }
  }
  for(const directory of directories)await walk(join(root,directory));
  files.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  return {files,warnings:files.filter(f=>f.lines>450&&f.lines<=500),violations:files.filter(f=>f.lines>500)};
}

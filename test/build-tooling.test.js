const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {createRequire}=require('node:module');
const cliRequire=createRequire(require.resolve('@capacitor/cli'));
const ionicRequire=createRequire(cliRequire.resolve('@ionic/utils-subprocess'));

test('security overrides stay scoped to unchanged Capacitor build tooling',()=>{
 const pkg=require('../package.json');
 assert.equal(pkg.devDependencies['@capacitor/cli'],'8.6.2');
 assert.equal(pkg.dependencies['@capacitor/core'],'8.6.2');
 assert.equal(pkg.dependencies['@capacitor/android'],'8.6.2');
 assert.deepEqual(pkg.overrides['@capacitor/cli'],{'cross-spawn':'7.1.1',tar:'8.1.2'});
 assert.equal(cliRequire('tar/package.json').version,'8.1.2');
 assert.equal(ionicRequire('cross-spawn/package.json').version,'7.1.1');
 assert.equal(typeof ionicRequire('cross-spawn'),'function');
 assert.equal(require('../package-lock.json').packages['node_modules/minimatch'].version,'11.0.10');
});

test('Capacitor subprocess consumer retains literal arguments with patched CommonJS spawn',{timeout:10000},async()=>{
 const {spawn}=cliRequire('@ionic/utils-subprocess');
 const args=['two words','quote"literal','back\\slash','001234'];
 const child=spawn(process.execPath,['-e','process.stdout.write(JSON.stringify(process.argv.slice(1)))',...args]);
 let output='',error='';child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>error+=b);
 await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',code=>code===0?resolve():reject(Error('Synthetic subprocess failed')));});
 assert.equal(error,'');assert.deepEqual(JSON.parse(output),args);
});

test('Capacitor template extraction works with the patched tar file/cwd Promise API',{timeout:10000},async()=>{
 const tar=cliRequire('tar');
 const template=cliRequire('./util/template');
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'plu-tooling-test-'));
 try{
  const source=path.join(root,'source'),dest=path.join(root,'dest'),archive=path.join(root,'synthetic.tar.gz');
  await fs.mkdir(source);await fs.writeFile(path.join(source,'fixture.txt'),'synthetic build compatibility only');
  await tar.create({file:archive,cwd:source,gzip:true},['fixture.txt']);
  await template.extractTemplate(archive,dest);
  assert.equal(await fs.readFile(path.join(dest,'fixture.txt'),'utf8'),'synthetic build compatibility only');
 }finally{await fs.rm(root,{recursive:true,force:true});}
});

'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {voice}=require('../scripts/voice.js');
const {parse}=voice();

test('voice and typed commands accept English, Roman Urdu and Urdu recognition results',()=>{
  const task={kind:'task',text:'PPL',minutes:25};
  for(const text of ['Hey Edwin, add task PPL for 25 minutes.', 'new task PPL twenty-five min', 'Kaam banao PPL 25 minute','کام لکھو PPL ۲۵ منٹ'])
    assert.deepEqual(parse(text),task);
  assert.deepEqual(parse('Add a task: Fold laundry'),{kind:'task',text:'Fold laundry',minutes:null});
  assert.deepEqual(parse('Remind me in five minutes to call home'),{kind:'reminder',minutes:5,text:'call home'});
  assert.deepEqual(parse('Yaad dilao 15 minute baad phone karna'),{kind:'reminder',minutes:15,text:'phone karna'});
  assert.deepEqual(parse('یاد دلاؤ پانچ منٹ بعد گھر فون کرنا'),{kind:'reminder',minutes:5,text:'گھر فون کرنا'});
  assert.deepEqual(parse('پلان بناؤ ۴۵ منٹ پڑھائی اور کام'),{kind:'plan',text:'45 minutes پڑھائی, کام'});
  for(const [text,kind] of [['Show progress','progress'],['Mansooba kholo','planner'],['Show habits','habits'],['Yaad dehani dikhao','reminders']])
    assert.deepEqual(parse(text),{kind});
});

test('unsupported commands, out-of-bounds durations and overlong drafts are refused',()=>{
  for(const bad of ['delete task','Cancel all device alerts','Show progress and erase notes','Open https://example.org','',null,
    'Add task Read for 1441 minutes','Remind me in 0 minutes to x','Remind me in 43201 min to x',
    'Remind me in 1e3 minutes to x','add task '+'x'.repeat(141),'plan '+'x'.repeat(400),'add task A\nB'])
    assert.equal(parse(bad),null);
});

// Exercise the actual hosted factory with no live browser or microphone.
function client(mic=true){
  const nodes={},calls=[];
  let engine;
  class Node {
    constructor(){this.children=[];this.value='';}
    set id(id){nodes[id]=this;this.name=id;}
    get id(){return this.name;}
    append(...children){this.children.push(...children);}
    replaceChildren(...children){this.children=children;}
    setAttribute(key,value){this[key]=value;}
    querySelector(){return this;}
    after(){} scrollIntoView(){} focus(){} dispatchEvent(){}
    showModal(){this.open=true;}
    close(){this.open=false;this.onclose?.();}
    click(){if(!this.disabled)this.onclick?.();}
  }
  class Speech {
    constructor(){engine=this;calls.push('mic');}
    start(){calls.push('start');}
    abort(){calls.push('abort');}
  }
  for(const key of ['desk','smart-input','smart','editor','title','minutes','rem-open','rem-dialog','rem-title','rem-at'])nodes[key]=new Node();
  nodes['rem-open'].onclick=()=>nodes['rem-dialog'].showModal();
  const document={documentElement:{lang:'en'},head:new Node(),body:new Node(),createElement:()=>new Node(),
    getElementById:id=>nodes[id],addEventListener(key,fn){this[key]=fn;}};
  const api=vm.runInNewContext('('+voice.toString()+')',{
    document,Event:class {},addEventListener(){},setTimeout(){},clearTimeout(){},
    webkitSpeechRecognition:mic?Speech:undefined,confirm:()=>false
  })({edit(){calls.push('edit');nodes.editor.open=true;},screen(index){calls.push('screen'+index);},icon:()=>new Node()});
  api.translate();
  api.shortcut.click();
  const input=nodes['voice-input'],apply=nodes['voice-apply'],listen=nodes['voice-listen'];
  const type=text=>{input.value=text;input.oninput();};
  return {api,nodes,calls,input,apply,listen,document,type,engine:()=>engine};
}

test('speech only starts after the mic tap and a result only previews the editable draft',()=>{
  const {nodes,calls,listen,engine,apply}=client();
  assert.match(nodes['voice-privacy'].textContent,/may send audio/);
  assert.deepEqual(calls,[]);
  listen.click();
  assert.equal(engine().lang,'en-GB');
  engine().onresult({results:[[{transcript:'Add task Workout for 20 minutes'}]]});
  assert.deepEqual(calls,['mic','start','abort']);
  assert.match(nodes['voice-preview'].textContent,/Workout/);
  apply.click();
  assert.deepEqual(calls,['mic','start','abort','edit']);
  assert.equal(nodes.title.value,'Workout');
  assert.equal(nodes.minutes.value,20);
});

test('leaving the page stops the microphone and ignores late recognition results',()=>{
  const {document,api,input,listen,engine,calls}=client();
  document.documentElement.lang='ur-Latn';api.translate();
  listen.click();
  assert.equal(engine().lang,'ur-PK');
  document.hidden=true;document.visibilitychange();
  engine().onresult({results:[[{transcript:'Open planner'}]]});
  assert.deepEqual(calls,['mic','start','abort']);
  assert.equal(input.value,'');
});

test('typing works without a microphone and never silently replaces a planning draft',()=>{
  const {nodes,apply,listen,calls,type}=client(false);
  assert.equal(listen.hidden,true);
  nodes['smart-input'].value='Keep me';
  type('Plan 45 minutes for revision and writing');apply.click();
  assert.equal(nodes['smart-input'].value,'Keep me');
  assert.deepEqual(calls,[]);
  nodes['smart-input'].value='';apply.click();
  assert.equal(nodes.smart.open,true);
  assert.equal(nodes['smart-input'].value,'45 minutes for revision and writing');
  assert.deepEqual(calls,['screen1']);
});

test('microphone denial leaves a working text input and reminder review',()=>{
  const {nodes,apply,listen,engine,calls,input,type}=client();
  listen.click();engine().onerror({error:'not-allowed'});
  assert.equal(input.readOnly,false);
  type('Remind me in 10 minutes to stretch');apply.click();
  assert.equal(nodes['rem-dialog'].open,true);
  assert.equal(nodes['rem-title'].value,'stretch');
  assert.match(nodes['rem-at'].value,/^\d{4}-\d\d-\d\dT\d\d:\d\d$/);
  assert.deepEqual(calls,['mic','start','abort']);
});

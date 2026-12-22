// QSOL-IMC · Apache-2.0 · Generated from Level-Edit by tools/relay.py.
// Browser-only subset. Editor prompts, patch editing and simulation agents omitted.
const module=undefined;

// Apache-2.0 · QSOL-IMC. Same data contract and movement model in the editor and CLI.
const Level = (() => {
  const tiles = '#.~SEabAB';
  const directions = [[0,-1],[1,0],[0,1],[-1,0]];
  const compass = 'NESW';
  const bit = t => t === 'a' ? 1 : t === 'b' ? 2 : 0;
  const integer = Number.isInteger;
  function requireThat(condition, code, message, details = {}) {
    if (!condition) throw Object.assign(new Error(message), {issue:{code,message,...details}});
  }
  function compile(input) {
    requireThat(input && typeof input === 'object' && !Array.isArray(input),'TYPE','Expected a JSON object.');
    const {format,name} = input;
    const plan = format === 'plan/1';
    requireThat(plan || format === 'le/1','FORMAT','Use le/1 or plan/1.');
    const fields = plan ? ['format','name','size','rooms','links','marks'] : ['format','name','rows','rooms'];
    fields.push('survey');
    for (const key of Object.keys(input)) requireThat(fields.includes(key),'FIELD','Unknown field: '+key.slice(0,50));
    requireThat(typeof name === 'string' && name.trim() && name.length <= 52 && !/[\x00-\x1f]/.test(name),
      'NAME','Use a name of 1–52 characters on one line.');
    const {rows,size} = input;
    if (plan) requireThat(Array.isArray(size) && size.length === 2,'SIZE','Expected size [width,height].');
    else requireThat(Array.isArray(rows) && typeof rows[0] === 'string','ROWS','Expected rows of text.');
    const [w,h] = plan ? size : [rows[0].length,rows.length];
    requireThat(integer(w) && integer(h) && w>=5 && w<=48 && h>=3 && h<=32,
      'SIZE','Width must be 5–48 and height 3–32.');
    const interior = (x,y) => integer(x) && integer(y) && x>0 && x<w-1 && y>0 && y<h-1;
    // Compiled maps retain the named regions as annotations. Only plans carve floors.
    const names=new Set();
    if(Object.hasOwn(input,'rooms')){
      requireThat(Array.isArray(input.rooms)&&input.rooms.length<=256,'LIST','Use up to 256 rooms.');
      input.rooms.forEach((room,i)=>{
        const path='rooms['+i+']';
        requireThat(Array.isArray(room)&&(room.length===4||room.length===5),'TUPLE',
          'Expected [x,y,width,height] with an optional name at '+path,{path});
        const [x,y,width,height,label]=room;
        requireThat(interior(x,y)&&integer(width)&&integer(height)&&width>0&&height>0&&
          interior(x+width-1,y+height-1),'BOUNDS',path+' must fit inside the border.',{path});
        if(room.length===5){
          requireThat(typeof label==='string'&&label.length>0&&label.length<=32&&label===label.trim()&&
            !/[\x00-\x1f\x7f\u2028\u2029]/.test(label),'ROOM_NAME','Use a trimmed name of 1–32 characters at '+path,{path});
          requireThat(!names.has(label.toLowerCase()),'ROOM_NAME','Duplicate room name at '+path,{path});
          names.add(label.toLowerCase());
        }
      });
    }
    let result = rows;
    if (plan) {
      const grid = Array.from({length:h},()=>Array(w).fill('#'));
      const seen = new Set();
      for (const field of ['rooms','links','marks']) {
        const items = input[field];
        requireThat(Array.isArray(items) && items.length<=256,'LIST',field+' must be an array of up to 256 entries.');
        items.forEach((item,i)=>{
          const path = field+'['+i+']', mark = field==='marks';
          requireThat(Array.isArray(item) && (field==='rooms'||item.length===(mark?3:4)),'TUPLE','Invalid tuple at '+path,{path});
          const [x,y,a,b] = item;
          requireThat(interior(x,y),'BOUNDS',path+' must start inside the border.',{path});
          if (mark) {
            requireThat(typeof a==='string' && a.length===1 && tiles.includes(a),'TILE','Bad tile at '+path,{path,x,y});
            const p = y*w+x;
            requireThat(!seen.has(p),'OVERLAP','Duplicate mark at '+path,{path,x,y});
            seen.add(p); grid[y][x]=a;
          } else {
            const room=field==='rooms';
            requireThat(integer(a) && integer(b) && (room ? a>0 && b>0 : x===a || y===b),
              'SHAPE',room?'Use positive room dimensions at '+path:'Use an axis-aligned link at '+path,{path});
            const u=room?x+a-1:a, v=room?y+b-1:b;
            requireThat(interior(u,v),'BOUNDS',path+' crosses the border.',{path});
            for(let j=Math.min(y,v);j<=Math.max(y,v);j++)
              grid[j].fill('.',Math.min(x,u),Math.max(x,u)+1);
          }
        });
      }
      result=grid.map(r=>r.join(''));
    }
    result.forEach((row,y)=>{
      requireThat(typeof row==='string' && row.length===w,'WIDTH','Row '+y+' must have '+w+' cells.',{y});
      for(let x=0;x<w;x++){
        requireThat(tiles.includes(row[x]),'TILE','Unknown tile at '+x+', '+y+'.',{x,y});
        requireThat(interior(x,y) || row[x]==='#','BORDER','Close the border at '+x+', '+y+'.',{x,y});
      }
    });
    const map={format:'le/1',name:name.trim(),rows:result.slice()};
    if(input.rooms?.length)map.rooms=input.rooms.map(r=>r.slice());
    if(Object.hasOwn(input,'survey'))map.survey=validateSurvey(input.survey,interior);
    return map;
  }

  function world(level) {
    const cells=level.rows.join(''), w=level.rows[0].length, h=level.rows.length;
    const need=(cells.includes('a')?1:0)|(cells.includes('b')?2:0);
    return {cells,w,h,need,start:cells.indexOf('S'),exit:cells.indexOf('E')};
  }
  function blocked(t,mask,need) {
    return !t || t==='#' || t==='~' || (t==='A' && !(mask&1)) ||
      (t==='B' && !(mask&2)) || (t==='E' && mask!==need);
  }
  function move(g,pos,mask,d) {
    const [dx,dy]=directions[d], next=pos+dx+dy*g.w, t=g.cells[next];
    return blocked(t,mask,g.need) ? null : {pos:next,mask:mask|bit(t)};
  }
  // Every rule is advisory to movement. Never make a map pass by blocking a shortcut.
  function validateSurvey(value, interior) {
    requireThat(value && typeof value==='object' && !Array.isArray(value),'SURVEY','Expected a survey object.');
    const survey={};
    for(const key of Object.keys(value)){
      const field='survey.'+key, data=value[key];
      if(key==='minSteps'){
        requireThat(integer(data)&&data>=0&&data<=6144,'MIN_STEPS','Set a minimum from 0 to 6144.',{path:field});
        survey.minSteps=data;
        continue;
      }
      const room=key==='optionalRooms';
      requireThat(room||key==='checkpoints','FIELD','Unknown survey rule: '+key.slice(0,50));
      requireThat(Array.isArray(data)&&data.length<=8,'LIST',field+' needs up to eight entries.',{path:field});
      const seen=new Set();
      survey[key]=data.map((tuple,i)=>{
        const path=field+'['+i+']';
        requireThat(Array.isArray(tuple)&&tuple.length===(room?4:2)&&tuple.every(integer),
          'TUPLE','Expected '+(room?'[x,y,width,height]':'[x,y]')+' at '+path,{path});
        const [x,y,w=1,h=1]=tuple;
        requireThat(w>0&&h>0&&interior(x,y)&&interior(x+w-1,y+h-1),'BOUNDS',path+' must fit inside the border.',{path});
        requireThat(!seen.has(tuple.join()),'DUPLICATE','Duplicate rule at '+path,{path,x,y});
        seen.add(tuple.join());
        return tuple.slice();
      });
    }
    return survey;
  }

  // Breadth-first search over (cell, relay mask). Exclusions affect one proof only.
  function search(g,exclude=()=>false,initialMask=0){
    const {cells,exit}=g,n=cells.length,start=g.start+initialMask*n;
    const parent=new Int32Array(n*4).fill(-1),via=new Uint8Array(n*4);
    const queue=[],visited=new Map();
    if(!exclude(g.start)){
      parent[start]=start;
      queue.push(start);visited.set(g.start,start);
    }
    let end=-1;
    for(let i=0;i<queue.length;i++){
      const id=queue[i],pos=id%n,mask=Math.floor(id/n);
      if(pos===exit){if(end<0)end=id;continue;}
      for(let d=0;d<4;d++){
        const next=move(g,pos,mask,d);
        if(!next||exclude(next.pos))continue;
        const key=next.pos+next.mask*n;
        if(parent[key]!==-1)continue;
        parent[key]=id;via[key]=d;queue.push(key);
        if(!visited.has(next.pos))visited.set(next.pos,key);
      }
    }
    function path(id){
      if(id===-1)return null;
      let s='';
      for(;id!==start;id=parent[id])s=compass[via[id]]+s;
      return s;
    }
    return {visited,explored:queue.length,route:path(end),path};
  }

  function trace(g,route){
    let p=g.start;
    const coords=[[p%g.w,Math.floor(p/g.w)]];
    for(const dir of route){
      const [dx,dy]=directions[compass.indexOf(dir)];
      p+=dy*g.w+dx;
      coords.push([p%g.w,Math.floor(p/g.w)]);
    }
    return coords;
  }

  function surveyLevel(g,rules,base,report){
    const {w}=g;
    const checks=report.checks=[];
    function record(rule,path,code,message,extra={},route=null,kind='counterexample'){
      const check={rule,path,ok:!code,message,...extra};
      checks.push(check);
      if(!code)return;
      check.code=code;
      if(route!==null)check.witness={kind,route,coordinates:trace(g,route)};
      report.issues.push({code,message,path,check:checks.length-1,...extra});
      report.ok=false;
    }
    if(rules.minSteps>0){
      const short=report.steps<rules.minSteps;
      record('minSteps','survey.minSteps',short?'TOO_SHORT':null,
        short?'Exit reached in '+report.steps+' steps. Minimum is '+rules.minSteps+'.':
          report.steps+' steps meets the minimum of '+rules.minSteps+'.',
        {minSteps:rules.minSteps,steps:report.steps},short?base.route:null);
    }
    for(const [i,[x,y,width,height]] of (rules.optionalRooms||[]).entries()){
      const path='survey.optionalRooms['+i+']',box={x,y,width,height};
      const dist=p=>Math.max(x-p%w,0,p%w-(x+width-1))+
        Math.max(y-Math.floor(p/w),0,Math.floor(p/w)-(y+height-1));
      const inside=p=>dist(p)===0;
      let nearest=g.start;
      for(const p of base.visited.keys())if(dist(p)<dist(nearest))nearest=p;
      if(!inside(nearest)){
        record('optionalRooms',path,'ROOM_UNREACHABLE','No reachable tile inside this room. Trace stops at the nearest reachable cell.',
          box,base.path(base.visited.get(nearest)),'nearest');
        continue;
      }
      const around=search(g,inside);
      if(around.route===null){
        record('optionalRooms',path,'ROOM_REQUIRED','Every solution enters this room. Add a way around it.',
          box,base.route,'required-crossing');
      }else{
        record('optionalRooms',path,null,'Reachable and skippable in '+around.route.length+' steps.',
          {...box,skipSteps:around.route.length});
      }
    }
    for(const [i,[x,y]] of (rules.checkpoints||[]).entries()){
      const bypass=search(g,p=>p===y*w+x).route;
      record('checkpoints','survey.checkpoints['+i+']',bypass===null?null:'BYPASS',
        bypass===null?'Every solution visits this tile.':'A '+bypass.length+'-step route skips this tile.',
        {x,y},bypass);
    }
  }

  function check(input) {
    let level;
    try { level=compile(input); }
    catch(e) { if(!e.issue) throw e; return {ok:false,issues:[e.issue]}; }
    const g=world(level), {cells,w,h,start,exit}=g;
    const point=p=>({x:p%w,y:Math.floor(p/w)});
    const issues=[],warnings=[];
    function issue(code,message,p=-1) { issues.push({code,message,...(p<0?{}:point(p))}); }
    for(const t of 'SEab'){
      const first=cells.indexOf(t), last=cells.lastIndexOf(t);
      if(first<0 && 'SE'.includes(t)) issue('MISSING','Place one '+t+'.');
      if(last!==first) issue('DUPLICATE','Keep only one '+t+'.',last);
      const door=t.toUpperCase();
      if(bit(t) && first<0 && cells.includes(door)) issue('NO_RELAY','Gate '+door+' requires relay '+t+'.',cells.indexOf(door));
    }
    const report={ok:false,width:w,height:h,issues,warnings,route:null};
    if(issues.length) return report;

    const base=search(g),{visited}=base;
    report.exploredStates=base.explored;
    report.reachableCells=visited.size;
    report.walkableCells=cells.replace(/[#~]/g,'').length;
    for(const t of 'ab'){
      const p=cells.indexOf(t);
      if(p>=0 && !visited.has(p)) issue('RELAY_BLOCKED','Reach '+t+' before opening '+t.toUpperCase()+'. Check walls and gates.',p);
    }
    if(base.route===null) issue('EXIT_BLOCKED','No route to E with all relays active.',exit);
    else {
      report.route=base.route;report.steps=base.route.length;report.ok=true;
      if(level.survey)surveyLevel(g,level.survey,base,report);
    }
    const count=report.walkableCells-visited.size;
    if(count){
      const p=Array.from(cells).findIndex((t,i)=>!'#~'.includes(t)&&!visited.has(i));
      warnings.push({code:'ISOLATED',message:count+' unvisited cell'+(count===1?'':'s')+' before completion.',...point(p)});
    }
    return report;
  }
  return {compile,check,world,move,blocked,bit,compass,directions,tiles,trace,
    routeFrom:(g,pos,mask)=>search({...g,start:pos},undefined,mask).route};
})();

// Shared by the offline editor and CLI. A revision identifies the entire source document.
const Architect = (() => {
  const engine=typeof module!=='undefined'?require('./engine.js'):Level;
  const copy=value=>JSON.parse(JSON.stringify(value));
  function expect(ok,message,code='PATCH'){
    if(!ok)throw Object.assign(new Error(message),{issue:{code,message}});
  }
  function canonical(value){
    if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
    if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>
      JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
    return JSON.stringify(value);
  }
  async function revision(source){
    engine.compile(source);
    const bytes=new TextEncoder().encode(canonical(source));
    expect(globalThis.crypto?.subtle,'Revision checks need Web Crypto. Open the standalone file, localhost or HTTPS.','CRYPTO');
    const hash=await globalThis.crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
  }
  return {canonical,revision};
})();

// QSOL-IMC · Apache-2.0. Compile a proof using the editor's actual movement rules.
const Translator=(()=>{
  const engine=typeof module!=='undefined'?require('./engine.js'):Level;
  function phaseOne(source){
    const report=engine.check(source);
    if(!report.ok)throw Object.assign(new Error(report.issues[0].message),{issue:report.issues[0]});
    const map=engine.compile(source),g=engine.world(map),route=report.route;
    const spawn=[g.start%g.w*2000+1000,Math.floor(g.start/g.w)*2000+1000,route[0]];
    let pos=g.start,mask=0,edges='',events='';
    for(const dir of route){
      // One bit per traversable neighbour at departure, including the way back.
      let pass=0;
      for(let d=0;d<4;d++)if(engine.move(g,pos,mask,d))pass|=1<<d;
      edges+=pass.toString(16);
      const next=engine.move(g,pos,mask,engine.compass.indexOf(dir));
      const t=g.cells[next.pos];
      events+=next.mask!==mask||'ABE'.includes(t)?t:'.';
      ({pos,mask}=next);
    }
    return {format:'phaseone/1',name:map.name,rows:map.rows,rooms:map.rooms||[],
      cellMM:2000,clearanceMM:250,spawn,route,edges,events};
  }
  return {phaseOne};
})();

// QSOL-IMC · Apache-2.0. Encounter overlays never modify map or movement rules.
const Director=(()=>{
  const L=typeof module!=='undefined'?require('./engine.js'):Level;
  const A=typeof module!=='undefined'?require('./architect.js'):Architect;
  const roles={
    runner:{range:4,power:28,period:1},
    sentry:{range:7,power:36,period:2},
    heavy:{range:5,power:52,period:3}
  };
  function check(ok,code,message){
    if(!ok)throw Object.assign(new Error(message),{issue:{code,message}});
  }
  const fields=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&
    Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
  const tuple=(p,n)=>Array.isArray(p)&&p.length===n&&p.every(Number.isInteger);
  const distance=([x,y],[u,v])=>Math.abs(x-u)+Math.abs(y-v);
  const inside=([x,y],[i,j,w,h])=>x>=i&&x<i+w&&y>=j&&y<j+h;

  // Traverse cell centres with integer crossing times. Even a corner contact
  // with a solid cell stops a ray. Test the same barriers as the walkthrough.
  function clear(g,[x,y],[u,v],mask){
    const dx=Math.abs(u-x),dy=Math.abs(v-y),sx=Math.sign(u-x),sy=Math.sign(v-y);
    const solid=(i,j)=>L.blocked(g.cells[j*g.w+i],mask,g.need);
    let a=1,b=1;
    while(x!==u||y!==v){
      const d=a*dy-b*dx;
      if(d===0&&(solid(x+sx,y)||solid(x,y+sy)))return false;
      if(d<=0){x+=sx;a+=2;}
      if(d>=0){y+=sy;b+=2;}
      if(solid(x,y))return false;
    }
    return true;
  }
  // A sleeping patrol starts at waypoint zero on first entry. An empty
  // trigger table is specific to one walk and never written to the layout.
  function enter(data,point,step,previous){
    const zone=data.zones.findIndex(r=>inside(point,r));
    if(zone<0||previous[zone]!=null)return previous;
    const next=previous.slice();
    while(next.length<=zone)next.push(null);
    next[zone]=step;
    return next;
  }
  function pose(unit,step,triggers=[]){
    if(unit.wake){
      const origin=triggers[unit.wake-1];
      if(origin==null||step<origin)return null;
      step-=origin;
    }
    const last=unit.path.length-1;
    if(!last)return unit.path[0];
    const i=Math.floor(step/roles[unit.kind].period)%(2*last);
    return unit.path[last-Math.abs(last-i)];
  }
  async function prepare(source){
    const map=L.compile(source),g=L.world(map),result=L.check(map);
    check(result.route,'NO_ROUTE','Solve the map before designing encounters.');
    const base=await A.revision(map);
    const xy=p=>[p%g.w,Math.floor(p/g.w)],index=([x,y])=>x+y*g.w;
    // A solved map can unlock every gate. Never use the exit as a corridor.
    const reach=new Set([g.start]);
    for(const pos of reach)for(let d=0;d<4;d++){
      const p=L.move(g,pos,g.need,d);
      if(p&&p.pos!==g.exit)reach.add(p.pos);
    }
    const legal=([x,y])=>x>0&&y>0&&x<g.w-1&&y<g.h-1&&map.rows[y][x]==='.'&&
      reach.has(x+y*g.w)&&distance([x,y],xy(g.start))>=3;
    function validate(data){
      check(fields(data,['format','base','units','zones'])&&data.format==='le-director/1','FORMAT','Expected an le-director/1 encounter file.');
      check(data.base===base,'STALE','Encounters belong to a different map revision.');
      check(Array.isArray(data.units)&&data.units.length<=12&&Array.isArray(data.zones)&&data.zones.length<=8,
        'LIMIT','Use up to 12 enemies and 8 ambush zones.');
      const used=new Set(),covered=new Set();
      data.units.forEach((unit,i)=>{
        const tag='Enemy '+(i+1);
        const wake=unit&&Object.hasOwn(unit,'wake');
        check(fields(unit,wake?['kind','path','wake']:['kind','path'])&&typeof unit.kind==='string'&&Object.hasOwn(roles,unit.kind),'ROLE',tag+' needs a runner, sentry or heavy role.');
        if(wake)check(Number.isInteger(unit.wake)&&unit.wake>=1&&unit.wake<=data.zones.length,
          'WAKE',tag+' needs a valid ambush zone number.');
        check(Array.isArray(unit.path)&&unit.path.length>=1&&unit.path.length<=32,'PATH',tag+' needs 1–32 patrol cells.');
        unit.path.forEach((p,j)=>{
          check(tuple(p,2)&&legal(p),'FLOOR',tag+' cell '+(j+1)+' needs reachable plain floor at least 3 tiles from spawn.');
          check(!j||distance(p,unit.path[j-1])===1,'JUMP',tag+' must move one cardinal tile per waypoint.');
          check(!used.has(index(p)),'CONFLICT','Patrol tracks must be disjoint. Repeated tile ('+p.join(', ')+').');
          used.add(index(p));
        });
      });
      data.zones.forEach((r,i)=>{
        check(tuple(r,4)&&r[2]>=1&&r[3]>=1&&r[2]<=g.w&&r[3]<=g.h&&r[0]>0&&r[1]>0&&r[0]+r[2]<g.w&&r[1]+r[3]<g.h,
          'ZONE','Zone '+(i+1)+' needs an interior [x,y,width,height].');
        for(let y=r[1];y<r[1]+r[3];y++)for(let x=r[0];x<r[0]+r[2];x++){
          check(legal([x,y]),'ZONE','Zone needs reachable plain floor, 3+ tiles from spawn. Check ('+x+', '+y+').');
          check(!covered.has(x+y*g.w),'OVERLAP','Ambush zones may not overlap.');
          covered.add(x+y*g.w);
        }
      });
      return data;
    }
    return {g,validate};
  }
  return {prepare,pose,roles,clear,enter};
})();

// QSOL-IMC · Apache-2.0. Discrete tactics shared by the editor, replays and AI.
const Combat=(()=>{
  const L=typeof module!=='undefined'?require('./engine.js'):Level;
  const D=typeof module!=='undefined'?require('./director.js'):Director;
  const weapons=[
    {name:'Swift S6',size:6,stock:12,damage:24,range:8},
    {name:'Tern P4',size:4,stock:4,damage:45,range:4}
  ];
  const types={
    runner:{hp:44,damage:16,delay:1,rest:0},
    sentry:{hp:70,damage:22,delay:1,rest:1},
    heavy:{hp:115,damage:44,delay:2,rest:1}
  };
  const limit=8192,defaults={power:100,armour:100};
  const sameKeys=(o,keys)=>o&&typeof o==='object'&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
  function check(ok,message){
    if(!ok)throw Object.assign(new Error(message),{issue:{code:'COMBAT',message}});
  }
  const sq=([x,y],[u,v])=>(x-u)**2+(y-v)**2;
  const letter=id=>id.toString(12);
  const fire=(slot,id)=>'stx'[slot]+letter(id);
  const reload=slot=>slot?'q':'r';
  function start(kit,layout,settings=defaults,reserveSpawn=false){
    kit.validate(layout);
    check(sameKeys(settings,['power','armour'])&&Object.values(settings).every(v=>Number.isInteger(v)&&v>=50&&v<=200),
      'Power and armour must be integers from 50 to 200.');
    const g=kit.g,xy=p=>[p%g.w,Math.floor(p/g.w)],index=([x,y])=>x+y*g.w;
    const bots=layout.units.map((unit,id)=>{
      const kind=unit.kind,max=Math.round(types[kind].hp*settings.armour/100);
      return {id,kind,max,hp:max,at:D.pose(unit,0),clock:0,charge:0,rest:0};
    });
    const p={pos:g.start,mask:0,hp:100,turn:0,kills:0,spent:0,status:'live',log:'',
      ammo:weapons.map(w=>({mag:w.size,reserve:w.stock})),events:[],triggers:[]};
    const occupied=pos=>bots.find(b=>b.hp&&b.at&&index(b.at)===pos);
    const clear=b=>b?.hp>0&&b.at&&D.clear(g,xy(p.pos),b.at,p.mask);
    const dist=b=>sq(xy(p.pos),b.at);
    const targets=()=>bots.filter(clear).sort((a,b)=>dist(a)-dist(b)||a.id-b.id);
    function enemies(hits){
      const point=xy(p.pos);
      p.triggers=D.enter(layout,point,p.turn,p.triggers);
      for(const b of bots){
        if(!b.hp)continue;
        const unit=layout.units[b.id],spec=types[b.kind],role=D.roles[b.kind];
        const track={kind:b.kind,path:unit.path};
        if(!b.at){
          // Delay a blocked spawn. Never materialise on the player or a pursuer.
          const tile=index(unit.path[0]);
          if(p.triggers[unit.wake-1]!=null&&tile!==p.pos&&!occupied(tile)){
            b.at=unit.path[0];p.events.push('Ambush · '+b.kind);
          }
          continue;
        }
        const distance2=dist(b);
        const sees=distance2<=role.range**2&&clear(b);
        const canAttack=sees&&(b.kind!=='runner'||distance2===1);
        if(b.charge){
          if(!canAttack){b.charge=0;continue;}
          if(--b.charge===0){
            if(b.kind!=='heavy'||b.lock===p.pos){
              const hit=Math.round(spec.damage*settings.power/100);
              // Attribute only HP actually removed, including a capped final hit.
              hits.push({unit:b.id+1,damage:Math.min(p.hp,hit)});
              p.hp=Math.max(0,p.hp-hit);
              p.events.push(b.kind+' −'+hit+' HP');
              if(!p.hp){p.status='lost';return;}
            }else p.events.push('Heavy dodged');
            b.rest=spec.rest;
          }
          continue;
        }
        if(b.rest){b.rest--;continue;}
        if(sees){
          if(!canAttack){
            const next=L.directions.map((_,d)=>L.move(g,index(b.at),p.mask,d))
              .filter(n=>n&&n.pos!==g.exit&&(!reserveSpawn||n.pos!==g.start)&&!occupied(n.pos)&&sq(point,xy(n.pos))<distance2)
              .sort((a,c)=>sq(point,xy(a.pos))-sq(point,xy(c.pos)))[0];
            if(next)b.at=xy(next.pos);
          }else{b.charge=spec.delay;b.lock=p.pos;}
        }else if(b.kind!=='runner'||sq(b.at,D.pose(track,b.clock))===0){
          // Resume the ping-pong track where it paused. A detached runner guards
          // its last pursuit position until it sees the player again.
          const at=D.pose(track,b.clock+1);
          if(!occupied(index(at))||index(at)===index(b.at)){b.at=at;b.clock++;}
        }
      }
    }
    // Reject commands before mutation. View rotation and slot selection are free.
    function step(cmd){
      check(p.status==='live','Run ended. Restart to play again.');
      check(typeof cmd==='string'&&/^(?:[NESW.rq]|[stx][0-9ab])$/.test(cmd),'Unknown combat action.');
      const hits=[];
      let healed=0,event='Hold position';
      if(L.compass.includes(cmd)){
        const n=L.move(g,p.pos,p.mask,L.compass.indexOf(cmd));
        check(n,'Path blocked. Check walls, gates and relays.');
        check(!occupied(n.pos),'Drone blocking the tile. Fire or pulse.');
        event='Moved '+cmd;
        if(n.mask!==p.mask){
          healed=Math.min(25,100-p.hp);p.hp+=healed;
          p.ammo.forEach((a,i)=>a.reserve+=weapons[i].size);
          event='Relay online · repaired and resupplied';
        }
        Object.assign(p,n);
        if(p.pos===g.exit)p.status='won';
      }else if(cmd==='r'||cmd==='q'){
        const i=cmd==='r'?0:1,a=p.ammo[i],n=Math.min(weapons[i].size-a.mag,a.reserve);
        check(n>0,a.reserve?'Magazine full.':'No reserve. Switch or use a close pulse.');
        a.mag+=n;a.reserve-=n;event=weapons[i].name+' reloaded';
      }else if(cmd!=='.'){
        const i='stx'.indexOf(cmd[0]),b=bots[parseInt(cmd[1],12)],w=weapons[i];
        check(clear(b),'No clear target.');
        check(dist(b)<=(w?.range||1)**2,'Out of range. Move closer or switch.');
        if(w){check(p.ammo[i].mag,'Empty. Reload, switch or pulse.');p.ammo[i].mag--;p.spent++;}
        const damage=w?.damage||20;
        b.hp=Math.max(0,b.hp-damage);
        event=b.kind+' −'+damage;
        if(!b.hp){p.kills++;b.charge=0;event=b.kind+' down';}
      }
      p.events=[event];p.turn++;p.log+=cmd;
      if(p.status==='live')enemies(hits);
      if(p.turn>=limit&&p.status==='live')p.status='limit';
      return {healed,hits};
    }
    function save(){return {format:'le-combat/1',layout,settings,actions:p.log};}
    return {g,p,bots,layout,settings,step,targets,occupied,dist,save};
  }
  return {start,weapons,defaults,fire,reload};
})();

// Apache-2.0 · Campaigns connect ordinary checked maps at their exits.
const WorldBuilder=(()=>{
  const node=typeof module!=='undefined';
  const L=node?require('./engine.js'):Level;
  const A=node?require('./architect.js'):Architect;
  const D=node?require('./director.js'):Director;
  const C=node?require('./combat.js'):Combat;
  const bytes=value=>new TextEncoder().encode(value);
  function check(ok,code,message,path){
    if(!ok)throw Object.assign(Error(message),{issue:{code,message,...(path?{path}:{})}});
  }
  function shape(value,keys,path){
    check(value&&typeof value==='object'&&!Array.isArray(value)&&
      Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k)),
      'WORLD_FIELDS','Expected '+keys.join(', ')+'.',path);
  }
  function list(value,min,max,path){
    check(Array.isArray(value)&&value.length>=min&&value.length<=max,'WORLD_LIST',
      'Expected '+min+'–'+max+' entries.',path);
  }
  const title=(s,n)=>typeof s==='string'&&s.length<=n&&s.trim()&&!/[\x00-\x1f]/.test(s);
  const has=(mask,i)=>Boolean(mask&(1<<i));

  // Every departure is from E with all local relays active. Thus a frontier
  // state only needs the current level and the set of earned passes.
  function graph(levels,links,start,finish){
    const nodes=new Map(),queue=[],used=new Set();
    function visit(i,mask){
      mask|=1<<i;
      const key=mask*levels.length+i;
      if(!nodes.has(key)){
        const state={i,mask,edges:[],parents:[],cost:i===finish?0:Infinity};
        nodes.set(key,state);queue.push(state);
      }
      return nodes.get(key);
    }
    const first=visit(start,0);
    for(const state of queue){
      for(const link of links){
        if(link.from!==state.i||!link.requires.every(i=>has(state.mask,i)))continue;
        const next=visit(link.to,state.mask);
        const walk=has(state.mask,link.to)?levels[link.to].again:levels[link.to].first;
        state.edges.push({next,walk});
        next.parents.push({state,length:walk.length});
        used.add(link);
      }
    }
    // Reverse shortest paths from all finish states. Positive lengths ensure
    // the optimal continuation always decreases cost, including on a cycle.
    const pending=new Set(queue);
    while(pending.size){
      let best;
      for(const s of pending)if(!best||s.cost<best.cost)best=s;
      if(!Number.isFinite(best.cost))break;
      pending.delete(best);
      for(const {state,length} of best.parents)state.cost=Math.min(state.cost,length+best.cost);
    }
    check(Number.isFinite(first.cost),'WORLD_LOCKED','No route to the final exit. Check pass requirements.');
    if(pending.size){
      const s=pending.values().next().value;
      const badges=levels.filter((_,i)=>has(s.mask,i)).map(l=>l.id);
      check(false,'WORLD_TRAP','No way to finish from '+levels[s.i].id+' after clearing '+badges.join(', ')+'.');
    }
    levels.forEach((l,i)=>check(queue.some(s=>s.i===i),'WORLD_UNREACHABLE','Cannot reach '+l.id+'.','levels.'+i));
    links.forEach((l,i)=>check(used.has(l),'WORLD_LINK','This connection never opens.','links.'+i));
    for(const s of queue)s.best=s.edges.find(e=>e.next.cost+e.walk.length===s.cost);
    return {first,count:queue.length};
  }

  async function prepare(input){
    const json=JSON.stringify(input);
    check(json&&bytes(json).length<=100000,'WORLD_SIZE','Keep the campaign within 100,000 bytes.');
    const world=JSON.parse(json);
    shape(world,['format','name','start','finish','levels','links'],'world');
    if(world.format==='le-world/2')return prepareCombat(world);
    check(world.format==='le-world/1'&&title(world.name,52),'WORLD','Use le-world/1 and a campaign name.');
    list(world.levels,2,8,'levels');list(world.links,1,56,'links');
    const ids=new Map(),badges=new Set();
    const levels=world.levels.map((level,i)=>{
      const path='levels.'+i;
      shape(level,['id','map','pass'],path);
      const {id,map,pass}=level;
      check(typeof id==='string'&&/^[a-z][a-z0-9-]{0,19}$/.test(id)&&!ids.has(id),
        'WORLD_ID','Use a unique lowercase level ID of 1–20 characters.',path+'.id');
      check(title(pass,24)&&!badges.has(pass.trim().toLowerCase()),'WORLD_PASS','Use a unique pass name of 1–24 characters.',path+'.pass');
      ids.set(id,i);badges.add(pass.trim().toLowerCase());
      const report=L.check(map);
      if(!report.ok){
        const issue=report.issues[0];
        check(false,'WORLD_MAP',id+' · '+issue.code+' · '+issue.message,path+'.map');
      }
      const compiled=L.compile(map),g=L.world(compiled);
      return {id,pass,name:compiled.name,g,first:report.route,again:L.routeFrom(g,g.start,g.need)};
    });
    function index(id,path){
      check(ids.has(id),'WORLD_REFERENCE','Choose an existing level ID.',path);
      return ids.get(id);
    }
    const start=index(world.start,'start'),finish=index(world.finish,'finish'),pairs=new Set();
    check(start!==finish,'WORLD_END','Choose a different final level.');
    const links=world.links.map((link,i)=>{
      const path='links.'+i;
      shape(link,['from','to','requires'],path);
      const from=index(link.from,path+'.from'),to=index(link.to,path+'.to');
      check(from!==finish&&from!==to&&!pairs.has(from+':'+to),'WORLD_LINK',
        'Use a unique directed connection from a non-final level to another level.',path);
      pairs.add(from+':'+to);
      list(link.requires,0,8,path+'.requires');
      const requires=link.requires.map(id=>index(id,path+'.requires'));
      check(new Set(requires).size===requires.length,'WORLD_PASS','Repeated pass requirement.',path);
      return {from,to,requires};
    });
    const {first,count}=graph(levels,links,start,finish);
    check(globalThis.crypto?.subtle,'CRYPTO','Use Web Crypto on localhost, HTTPS or offline.');
    const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes(A.canonical(world)));
    const base=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    const initial=()=>({format:'le-journey/1',base,legs:[{level:world.start,walk:''}]});
    const solution=initial();
    solution.legs[0].walk=levels[start].first;
    for(let s=first;s.best;s=s.best.next)
      solution.legs.push({level:levels[s.best.next.i].id,walk:s.best.walk});

    // Restore only by replay. A save cannot assert an inventory, position or win.
    function review(journey=initial()){
      shape(journey,['format','base','legs'],'journey');
      check(journey.format==='le-journey/1','JOURNEY','Expected le-journey/1.');
      check(journey.base===base,'STALE','This journey belongs to a different campaign revision.');
      list(journey.legs,1,256,'legs');
      const progress=levels.map(l=>({id:l.id,visits:0,relays:0,cleared:false}));
      let state=first,pos,steps=0;
      for(const [j,leg] of journey.legs.entries()){
        const path='legs.'+j;
        shape(leg,['level','walk'],path);
        if(j){
          const edge=state.edges.find(e=>levels[e.next.i].id===leg.level);
          check(edge,'JOURNEY_LINK','No open connection to this level.',path);
          state=edge.next;
        }
        const {id,g}=levels[state.i],record=progress[state.i];
        check(leg.level===id,'JOURNEY_START','Begin at '+world.start+'.',path);
        check(typeof leg.walk==='string'&&/^[NESW]*$/.test(leg.walk),'JOURNEY_WALK','Use NESW moves.',path);
        steps+=leg.walk.length;
        check(steps<=80000,'JOURNEY_LIMIT','Use at most 80,000 total moves.',path);
        pos=g.start;
        record.visits++;
        for(let t=0;t<leg.walk.length;t++){
          const next=pos!==g.exit&&L.move(g,pos,record.relays,L.compass.indexOf(leg.walk[t]));
          check(next,'JOURNEY_MOVE',id+' · illegal move '+(t+1)+'.',path+'.walk');
          pos=next.pos;record.relays=next.mask;
        }
        if(pos===g.exit)record.cleared=true;
        else check(j===journey.legs.length-1,'JOURNEY_EXIT','Reach E before travelling.',path);
      }
      const {g,id}=levels[state.i],mask=progress[state.i].relays;
      const atExit=pos===g.exit,complete=atExit&&state.i===finish;
      const route=atExit?'':L.routeFrom(g,pos,mask);
      const exits=links.filter(l=>l.from===state.i).map(l=>{
        const missing=l.requires.filter(i=>!progress[i].cleared).map(i=>levels[i].pass);
        return {to:levels[l.to].id,missing,open:atExit&&!missing.length};
      });
      return {format:'le-campaign/1',base,states:count,optimalSteps:levels[start].first.length+first.cost,
        solution,journey,steps,progress,level:id,at:[pos%g.w,Math.floor(pos/g.w)],atExit,complete,
        passes:levels.filter((_,i)=>progress[i].cleared).map(l=>l.pass),exits,
        remaining:route.length+state.cost,route,next:state.best?levels[state.best.next.i].id:null};
    }
    return {base,review};
  }
  // Version 2 keeps the v1 graph proof and adds a Director overlay per map.
  // Only the action history crosses the save boundary. All stats are derived.
  async function prepareCombat(world){
    list(world.levels,2,8,'levels');
    const plain=world.levels.map((level,i)=>{
      shape(level,['id','map','pass','layout'],'levels.'+i);
      const {id,map,pass}=level;
      return {id,map,pass};
    });
    const graph=await prepare({...world,format:'le-world/1',levels:plain});
    const kits=new Map();
    for(const {id,map,layout} of world.levels){
      const kit=await D.prepare(map);
      kit.validate(layout);
      kits.set(id,{kit,layout});
    }
    const hash=await globalThis.crypto.subtle.digest('SHA-256',bytes(A.canonical(world)));
    const base=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
    function review(journey={format:'le-journey/2',base,legs:[{level:world.start,actions:''}]}){
      shape(journey,['format','base','legs'],'journey');
      check(journey.format==='le-journey/2','JOURNEY','Choose a combat journey.');
      check(journey.base===base,'STALE','This journey belongs to a different campaign revision.');
      list(journey.legs,1,256,'legs');
      let length=0;
      const legs=journey.legs.map((leg,i)=>{
        shape(leg,['level','actions'],'legs.'+i);
        check(typeof leg.actions==='string'&&(length+=leg.actions.length)<=80000,
          'JOURNEY_LIMIT','Use at most 80,000 action characters.');
        check(/^(?:[NESW.rq12]|[stx][0-9ab])*$/.test(leg.actions),'COMBAT','Invalid action.');
        return {level:leg.level,walk:leg.actions.replace(/[^NESW]/g,'')};
      });
      const route=graph.review({format:'le-journey/1',base:graph.base,legs});
      const sessions=new Map();
      let match,slot=0,turns=0;
      for(const {level,actions} of journey.legs){
        const {kit,layout}=kits.get(level);
        const carried=match?.p;
        if(!sessions.has(level))sessions.set(level,C.start(kit,layout,C.defaults,true));
        match=sessions.get(level);
        const {p}=match;
        if(carried){
          check(carried.status==='won','COMBAT','Survive the previous level before travelling.');
          // Enemy health, patrol clocks, ambush triggers and relays stay in
          // their own session. Only the player's inventory and totals travel.
          const {hp,ammo,spent,kills}=carried;
          Object.assign(p,{pos:kit.g.start,status:'live',hp,ammo,spent,kills,events:[],turn:0,log:''});
        }
        for(let i=0;i<actions.length;){
          check(p.status==='live','COMBAT','Cannot act after the encounter ends.');
          const c=actions[i++];
          if(c==='1'||c==='2'){slot=Number(c)-1;continue;}
          if('strq'.includes(c))check((slot?'tq':'sr').includes(c),'COMBAT','Switch weapons first.');
          match.step('stx'.includes(c)?c+actions[i++]:c);
          turns++;
        }
      }
      const {p,bots}=match;
      const targets=match.targets().map(b=>({id:b.id,distance2:match.dist(b)}));
      const combat={hp:p.hp,slot,ammo:p.ammo,status:p.status,turns,kills:p.kills,spent:p.spent,
        events:p.events,bots,targets,walk:legs.at(-1).walk};
      // A shortest geometric path makes no promise of combat survival.
      return {...route,format:'le-campaign/2',base,journey,solution:null,combat};
    }
    return {base,review};
  }
  // A portable expedition contains an entire winning action history, never
  // a trusted score. Split token pairs before exposing live takeover points.
  async function expedition(input){
    const data=JSON.parse(JSON.stringify(input));
    shape(data,['format','world','journey'],'expedition');
    const {world,journey}=data;
    check(data.format==='le-expedition/1'&&world?.format==='le-world/2'&&journey?.format==='le-journey/2',
      'EXPEDITION','Expected a combat world and its winning journey.');
    list(world.levels,2,4,'levels');
    list(journey.legs,world.levels.length,world.levels.length,'legs');
    const kit=await prepare(world),win=kit.review(journey);
    check(win.complete&&win.combat.status==='won'&&win.combat.turns<=2048,
      'EXPEDITION','Finish the campaign in at most 2,048 turns.');
    let first=0;
    const stages=journey.legs.map(({level,actions},i)=>{
      const stage=world.levels[i];
      check(level===stage.id,'EXPEDITION','Visit each stage once in listed order.');
      const turns=actions.match(/[12]*(?:[stx][0-9ab]|[NESW.rq])/g);
      const row={name:stage.map.name,first,count:turns.length,turns};
      first+=turns.length;
      return row;
    });
    function checkpoint(index,turn){
      const stage=stages[index];
      check(Number.isInteger(index)&&stage&&Number.isInteger(turn)&&turn>=0&&turn<=stage.count,
        'EXPEDITION','Choose a stage and turn within the recording.');
      const legs=journey.legs.slice(0,index).map(leg=>({...leg}));
      legs.push({level:journey.legs[index].level,actions:stage.turns.slice(0,turn).join('')});
      return kit.review({format:journey.format,base:kit.base,legs});
    }
    return {world,kit,win,stages,checkpoint};
  }
  return {prepare,expedition};
})();

const {phaseOne}=Translator;
export {WorldBuilder,phaseOne,Combat};

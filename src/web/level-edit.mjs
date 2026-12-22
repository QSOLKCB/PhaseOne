// QSOL-IMC · Apache-2.0 · Level-Edit a1fea04187f612260651e0f5a19c2c3e3295b6f2
// ES module adaptation of engine.js, translator.js (phaseOne), world.js and
// architect.js (canonical). The editor UI, prompts and CommonJS glue are omitted.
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

function phaseOne(source){
  const report=Level.check(source);
  if(!report.ok)throw Object.assign(new Error(report.issues[0].message),{issue:report.issues[0]});
  const map=Level.compile(source),g=Level.world(map),route=report.route;
  const spawn=[g.start%g.w*2000+1000,Math.floor(g.start/g.w)*2000+1000,route[0]];
  let pos=g.start,mask=0,edges='',events='';
  for(const dir of route){
    // One bit per traversable neighbour at departure, including the way back.
    let pass=0;
    for(let d=0;d<4;d++)if(Level.move(g,pos,mask,d))pass|=1<<d;
    edges+=pass.toString(16);
    const next=Level.move(g,pos,mask,Level.compass.indexOf(dir));
    const t=g.cells[next.pos];
    events+=next.mask!==mask||'ABE'.includes(t)?t:'.';
    ({pos,mask}=next);
  }
  return {format:'phaseone/1',name:map.name,rows:map.rows,rooms:map.rooms||[],
    cellMM:2000,clearanceMM:250,spawn,route,edges,events};
}

// Apache-2.0 · Campaigns connect ordinary checked maps at their exits.
const WorldBuilder=(()=>{
  const L=Level;
  function canonical(value){
    if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
    if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>
      JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
    return JSON.stringify(value);
  }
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
    const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes(canonical(world)));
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
  return {prepare};
})();

export {WorldBuilder,phaseOne};

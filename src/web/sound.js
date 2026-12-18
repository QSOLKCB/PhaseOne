// Web Audio synthesis. No media downloads or autoplay.
export function soundscape(){
 let ctx,bus,wind,lastStorm=-1,shots=0,won=false;
 function tone(hz,end,length,level,delay=0){
   const o=ctx.createOscillator(),a=ctx.createGain(),t=ctx.currentTime+delay;
   o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(end,t+length);
   a.gain.setValueAtTime(level,t);a.gain.exponentialRampToValueAtTime(.0001,t+length);
   o.connect(a).connect(bus);o.start(t);o.stop(t+length);
 }
 return {
   enable(on){
     if(!window.AudioContext)return;
     if(!on){ctx?.suspend();return}
     if(ctx){ctx.resume();return}
     ctx=new AudioContext();bus=ctx.createGain();bus.gain.value=.38;bus.connect(ctx.destination);
     const b=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),data=b.getChannelData(0);
     for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
     const src=ctx.createBufferSource();src.buffer=b;src.loop=true;
     const filter=ctx.createBiquadFilter();filter.frequency.value=860;wind=ctx.createGain();
     wind.gain.value=.18;src.connect(filter).connect(wind).connect(bus);src.start();
   },
   update(s,t){
     if(ctx){
       if(shots<s.shots){
         tone(720,65,.21,.65);
         if(s.result===4)tone(990,1320,.48,.26,.08);
       }
       if(!won&&s.finish)[220,330,440,660].forEach((v,i)=>tone(v,v,2,.36,i*.2));
       const storm=Math.floor((t+3)/9);
       if(storm!==lastStorm && lastStorm>=0 && !s.finish)tone(98,26,2.4,.71);
       lastStorm=storm;
       wind.gain.setTargetAtTime(s.finish?.046:.2+.05*Math.sin(t),ctx.currentTime,.3);
     }
     shots=s.shots;won=!!s.finish;
   }
 };
}

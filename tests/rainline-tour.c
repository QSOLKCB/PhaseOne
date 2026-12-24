/* Drive the actual public input API, with no teleport or state patches. */
#include "../src/core/rainline.h"
#include "rainline-world.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>

static int word(const uint8_t *p){
    return p[0]+256*p[1]+65536*p[2]+(p[3]==255?-16777216:0);
}
static int direction(double v,double length){
    return length>0?(int)round(v*10000/length):0;
}
int main(int argc,char **argv){
    if(argc!=3)return 2;
    uint32_t seed=(uint32_t)strtoul(argv[1],0,10);
    rn_init(seed);
    int side=atoi(argv[2]),s[WORDS];
    for(int frame=0;frame<36000;frame++){
        uint8_t *p=rn_state();
        for(int i=0;i<WORDS;i++)s[i]=word(p+4*i);
        if(s[STATUS]==WON&&s[PASSES]==31){
            fprintf(stderr,"PASS %d ticks / %d HP / %d shots\n",frame,s[HP],s[SHOTS]);
            return 0;
        }
        if(s[STATUS]==DEAD)break;
        int x=s[X],z=s[Z],site=s[SITE],link=0;
        if(s[STATUS]==LINKS){
            if(site==0)link=side;
            else if(site==3)link=1;
            else link=(s[PASSES]&6)==6?2:1;
        }
        int k=0;
        while(k<3&&(s[POWER]&(1<<k)))k++;
        int tz=k==3?-21600:(1-k)*10800;
        int tx=rn_road(tz)+(k==3?0:500);
        if(k<3&&!(s[CACHE]&(1<<k))){tz+=900;tx-=1000;}
        if(z>tz+360&&!(k<3&&(s[CACHE]&(1<<k))&&z<tz+1250)){tz=z-290;tx=rn_road(tz);}
        int flags=SPRINT|((k==3&&side==2)?0:USE),dx=tx-x,dz=tz-z,ax=0,ay=0,az=0;
        double best=2100;
        for(int i=0;i<9;i++){
            int *b=s+BOTS+STRIDE*i;
            if(!b[HEALTH])continue;
            int u=b[BX]-x,v=b[BZ]-z;
            int y=rn_height(b[BX],b[BZ])+(int[]){100,135,145}[roles[site][i]]-rn_height(x,z)-162;
            double d=hypot(hypot(u,v),y);
            if(d<best){
                ax=direction(u,d);ay=direction(y,d);az=direction(v,d);best=d;
            }
        }
        if(best<2100){
            if(best<1350)dx=dz=0;
            flags|=s[MAG+2]?FIRE:RELOAD;
        }
        double length=hypot(dx,dz);
        int a[]={direction(dx,length),direction(dz,length),ax,ay,az,flags,3,link};
        for(int i=0;i<8;i++){
            uint16_t v=(uint16_t)a[i];
            putchar(v&255);putchar(v>>8);
        }
        rn_step(a[0],a[1],ax,ay,az,flags,3,link);
    }
    fprintf(stderr,"Stopped at %d (%d,%d) HP %d Power %d Shots %d\n",s[SITE],s[X],s[Z],s[HP],s[POWER],s[SHOTS]);
    for(int i=0;i<9;i++){int *b=s+BOTS+STRIDE*i;fprintf(stderr,"bot %d %d %d hp %d\n",i,b[BX],b[BZ],b[HEALTH]);}
    return 1;
}

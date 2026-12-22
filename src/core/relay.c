/* QSOL-IMC · Apache-2.0. Portable simulation for translated Level-Edit maps. */
#include "relay.h"
#include "fixed.h"

enum { CELL=2000, SPEED=50 };
static uint8_t staging[48*32], tiles[48*32], input[6], output[24];
static int width,height,start,heading,need;
static int x,z,yaw,mask,won;
static uint32_t tick;

uint8_t *rl_layout(void) {return staging;}
uint8_t *rl_input(void) {return input;}
uint8_t *rl_output(void) {return output;}

static void publish(void) {
    write_u32(output,tick);
    write_u32(output+4,x);
    write_u32(output+8,z);
    write_u32(output+12,yaw);
    write_u32(output+16,mask);
    write_u32(output+20,won);
}

void rl_reset(void) {
    if(!width)return;
    x=(start%width)*CELL+CELL/2;
    z=(start/width)*CELL+CELL/2;
    yaw=heading*900;
    mask=won=0;
    tick=0;
    for(int i=0;i<6;i++)input[i]=0;
    publish();
}

int rl_load(int w,int h,int dir) {
    if(w<5||w>48||h<3||h>32||dir<0||dir>3)return 0;
    int spawn=-1,exit_seen=0,relays=0,gates=0;
    for(int i=0;i<w*h;i++){
        int t=staging[i];
        if((i<w||i>=w*(h-1)||i%w==0||i%w==w-1)&&t!='#')return 0;
        switch(t){
            case '#':case '~':case '.':break;
            case 'S':if(spawn>=0)return 0;spawn=i;break;
            case 'E':if(exit_seen)return 0;exit_seen=1;break;
            case 'a':case 'b':{
                int bit=t=='a'?1:2;
                if(relays&bit)return 0;
                relays|=bit;
                break;
            }
            case 'A':case 'B':gates|=t=='A'?1:2;break;
            default:return 0;
        }
    }
    if(spawn<0||!exit_seen||(gates&~relays))return 0;
    for(int i=0;i<w*h;i++)tiles[i]=staging[i];
    width=w;height=h;start=spawn;heading=dir;need=relays;
    rl_reset();
    return 1;
}

int rl_clear(int px,int pz) {
    if(px<CELL||pz<CELL||px>=(width-1)*CELL||pz>=(height-1)*CELL)return 0;
    const int cx=px/CELL,cz=pz/CELL;
    for(int j=cz-1;j<=cz+1;j++)for(int i=cx-1;i<=cx+1;i++){
        int t=tiles[j*width+i];
        if(t=='#'||t=='~'||(t=='A'&&!(mask&1))||(t=='B'&&!(mask&2))||
           (t=='E'&&mask!=need)){
            if(overlaps_obstacle(px,pz,i*CELL,(i+1)*CELL,j*CELL,(j+1)*CELL))return 0;
        }
    }
    return 1;
}

static void enter(void) {
    int t=tiles[(z/CELL)*width+x/CELL];
    if(t=='a')mask|=1;
    if(t=='b')mask|=2;
    if(t=='E')won=1;
}

void rl_step(void) {
    if(!width||won)return;
    int f=clamp(read_i16(input),-1,1),r=clamp(read_i16(input+2),-1,1);
    yaw=(yaw+read_i16(input+4)%3600+3600)%3600;
    int speed=abs32(f)+abs32(r)==2?35:SPEED;
    int s=sin_deci(yaw),c=cos_deci(yaw);
    int dx=(f*s+r*c)*speed/10000,dz=(r*s-f*c)*speed/10000;
    if(rl_clear(x+dx,z)){x+=dx;enter();}
    if(!won&&rl_clear(x,z+dz)){z+=dz;enter();}
    tick++;
    publish();
}

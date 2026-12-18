/* Copyright 2026 QSOL-IMC. Apache-2.0. PHASEONE-002, 60 Hz. */
#include "breakwater.h"
#include "fixed.h"

enum { WAKE=1, WEST=2, EAST=4, SURGE=8, BEACON=16 };
enum { MISS, RANGE, BLOCKED, CLOSED, READY, LOCKED };
/* x,z of iris, port, starboard, console. Then two solid XZ footprints
 * (x0,x1,z0,z1), deck centre limit and secondary link range. All in mm. */
static const int32_t map[]={
  0,-8400, -7300,-1500, 7300,-1500, 0,6650,
  -3100,-1650,0,2200, 1650,3100,0,2200, 6250,5000
};
static struct {
  uint32_t tick, links, shots, fired, result, finish;
  int32_t x,z,yaw,pitch;
} s;
static uint8_t input[8],output[BW_BYTES];
uint32_t bw_input(void){return (uint32_t)(uintptr_t)input;}
uint32_t bw_output(void){return (uint32_t)(uintptr_t)output;}
uint32_t bw_abi(void){return 1;}
int32_t bw_layout(uint32_t i){return i<sizeof map/sizeof *map?map[i]:0;}
void bw_reset(void){
  s.tick=s.links=s.shots=s.fired=s.result=s.finish=0;
  s.x=s.yaw=s.pitch=0;
  s.z=4500;
}
static int solid(int32_t x,int32_t z) {
  for(int i=8;i<16;i+=4)
    if(overlaps_obstacle(x,z,map[i],map[i+1],map[i+2],map[i+3]))return 1;
  return 0;
}
/* Separating axes of segment and rectangle. A tangent blocks. All products
 * are bounded by 2 * 15000^2. The generators extend above eye height. */
static int occluded(int32_t x,int32_t z) {
  int32_t dx=x-s.x,dz=z-s.z;
  for(int i=8;i<16;i+=4) {
    int32_t a=map[i],b=map[i+1],c=map[i+2],d=map[i+3];
    if((s.x<a&&x<a)||(s.x>b&&x>b)||(s.z<c&&z<c)||(s.z>d&&z>d))continue;
    int32_t dist=dx*(c+d-2*s.z)-dz*(a+b-2*s.x);
    if(abs32(dist)<=abs32(dx)*(d-c)+abs32(dz)*(b-a))return 1;
  }
  return 0;
}
static int at_console(void) {
  int32_t dz=s.z-map[7];
  return s.x*s.x+dz*dz<=1800*1800;
}
static uint32_t apertures(void) {
  uint32_t t=s.tick%300u;
  return ((!(s.links&WAKE)||t<150u)?1u:0u) |
         ((t+60u)%300u<180u?2u:0u) | ((t+210u)%300u<180u?4u:0u);
}
/* Aim at eye-level receivers. The horizontal and vertical tolerances
 * scale with range as a fixed physical aperture, not an angular cone. */
static uint32_t aim(uint32_t *id) {
  int32_t sn=sin_deci(s.yaw),cs=cos_deci(s.yaw);
  *id=0;
  for(int i=0;i<3;i++) {
    int32_t x=map[2*i],z=map[2*i+1],dx=x-s.x,dz=z-s.z;
    int32_t along=dx*sn-dz*cs,side=dx*cs+dz*sn,r=i?440:670;
    if(along<=0 || abs32(side)>r*10000 ||
       (int64_t)along*abs32(sin_deci(s.pitch))>(int64_t)r*10000*cos_deci(s.pitch))continue;
    *id=1u<<i;
    if((i==0 && s.links!=0 && s.links!=7) ||
       (i!=0 && (!(s.links&WAKE)||(s.links&*id))))return LOCKED;
    if(occluded(x,z))return BLOCKED;
    if(i && dx*dx+dz*dz>map[17]*map[17])return RANGE;
    return (apertures()&*id)?READY:CLOSED;
  }
  return MISS;
}
int32_t bw_step(const uint8_t *p,uint32_t n) {
  if(!p)return P1_ERR_NULL;
  if(n!=8)return P1_ERR_LENGTH;
  uint32_t f=p[0];
  int32_t yaw=read_i16(p+1),pitch=read_i16(p+3);
  if((f&128u)||p[5]||p[6]||p[7]||abs32(yaw)>300||abs32(pitch)>300||
     s.tick==UINT32_MAX)return P1_ERR_RECORD;
  s.tick++;
  s.yaw=(s.yaw+yaw+5400)%3600-1800;
  s.pitch=clamp(s.pitch+pitch,-800,800);
  int32_t forward=!!(f&P1_FORWARD)-!!(f&P1_BACK);
  int32_t right=!!(f&P1_RIGHT)-!!(f&P1_LEFT);
  int32_t speed=(f&BW_FOCUS)?40:80;
  if(forward && right)speed=speed*707/1000;
  int32_t sn=sin_deci(s.yaw),cs=cos_deci(s.yaw);
  int32_t x=clamp(s.x+(forward*sn+right*cs)*speed/10000,-map[16],map[16]);
  int32_t z=clamp(s.z+(right*sn-forward*cs)*speed/10000,-map[16],map[16]);
  if(!solid(x,s.z))s.x=x;
  if(!solid(s.x,z))s.z=z;
  if((f&BW_USE)&&s.links==15u&&at_console()){
    s.links|=BEACON;
    s.finish=s.tick;
  }
  if((f&P1_FIRE)&&!(s.links&SURGE)&&(!s.fired||s.tick-s.fired>=15u)) {
    uint32_t id;
    s.fired=s.tick;
    s.shots++;
    s.result=aim(&id);
    if(s.result==READY)s.links|=(id==WAKE&&s.links==7u)?SURGE:id;
  }
  return P1_OK;
}
int32_t bw_write(uint8_t *p,uint32_t n) {
  if(!p)return P1_ERR_NULL;
  if(n<BW_BYTES)return P1_ERR_BUFFER;
  uint32_t id,reason=aim(&id);
  const uint32_t words[]={s.tick,(uint32_t)s.x,(uint32_t)s.z,(uint32_t)s.yaw,
      (uint32_t)s.pitch,s.links,apertures(),id,reason,s.shots,s.fired,
      s.result,(uint32_t)at_console(),s.finish,s.tick%300u};
  p[0]='B';p[1]='W';p[2]='S';p[3]='1';
  for(unsigned i=0;i<15;i++)write_u32(p+4+i*4,words[i]);
  return P1_OK;
}

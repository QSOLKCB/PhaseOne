/* Copyright 2026 QSOL-IMC. Apache-2.0. Fixed tick, integer-only Foundry. */
#include "foundry.h"
#include "fixed.h"

enum { WEST=1, EAST=2, BOTH=3, GUARDS=5, ESCORT=3, WARDEN=4 };
enum { NONE, HIT, KILL, SHIELD, OVERHEAT, PUMP, DENIED, CAST };
/* x0,x1,z0,z1 in millimetres. The last entry is the moving blast door. */
static const int32_t solids[][4]={
  {-28000,-27000,-31000,11000},{27000,28000,-31000,11000},
  {-27000,27000,-31000,-30000},{-27000,27000,10000,11000},
  {-27000,-8000,-30000,-7500},{8000,27000,-30000,-7500},
  {-27000,-8000,7500,10000},{8000,27000,7500,10000},
  {-13000,-8000,-7500,-2500},{8000,13000,-7500,-2500},
  {-13000,-8000,2500,7500},{8000,13000,2500,7500},
  {-8000,-2500,-15000,-10000},{2500,8000,-15000,-10000},
  {-3750,-2650,3600,4800},{2650,3750,3600,4800},
  {-3750,-2650,-5400,-4200},{2650,3750,-5400,-4200},
  {-20800,-19200,3200,4500},{-20800,-19200,-4500,-3200},
  {19200,20800,3200,4500},{19200,20800,-4500,-3200},
  {-3400,-2300,-20500,-19100},{2300,3400,-20500,-19100},
  {-2500,2500,-10600,-10000}
};
static const int32_t metal[][4]={
  {-7400,-4800,-9400,-2400},{4800,7400,-9400,-2400},
  {-7400,-4800,2400,9400},{4800,7400,2400,9400},
  {-17300,-15400,-7400,-1400},{-17300,-15400,1400,7400},
  {15400,17300,-7400,-1400},{15400,17300,1400,7400},
  {-7400,-3500,-29400,-16500},{3500,7400,-29400,-16500}
};
static const int32_t stations[][4]={
  {-26600,0,0,0},{26600,0,0,0},{0,-29600,0,0}
};
static const int32_t rail[][4]={
  {0,-1900,3,1150},{-21000,0,4,1350},{21000,0,4,1350},
  {0,-19000,4,1450},{0,-25000,10,1800}
};
#define COUNT(a) (sizeof(a)/sizeof((a)[0]))
#define DOOR (COUNT(solids)-1)
typedef struct {
  int32_t x,z,lock_x,lock_z;
  uint32_t hp,charge;
} Machine;
static struct {
  int32_t x,z,yaw,pitch;
  uint32_t tick,hp,pumps,heat,jammed,shots,fired,result,event_tick;
  uint32_t hurt,finished,gate,damage,hit_id;
  Machine bot[GUARDS];
} s;
static uint8_t input[8],output[FD_SIZE];
uint32_t fd_input(void){return (uint32_t)(uintptr_t)input;}
uint32_t fd_output(void){return (uint32_t)(uintptr_t)output;}
uint32_t fd_abi(void){return 1;}
int32_t fd_layout(uint32_t group,uint32_t row,uint32_t field){
  const int32_t (*a)[4];
  uint32_t n;
  switch(group){
    case 0:a=solids;n=COUNT(solids);break;
    case 1:a=metal;n=COUNT(metal);break;
    case 2:a=stations;n=COUNT(stations);break;
    case 3:a=rail;n=COUNT(rail);break;
    default:return 0;
  }
  if(row==UINT32_MAX)return (int32_t)n;
  return row<n&&field<4?a[row][field]:0;
}
static uint32_t wall_count(void){return s.gate<60?COUNT(solids):DOOR;}
static int body(unsigned i,int32_t dx,int32_t dz){
  int32_t radius=i==WARDEN?1400:910;
  return (int64_t)dx*dx+(int64_t)dz*dz<(int64_t)radius*radius;
}
static int solid(int32_t x,int32_t z){
  /* Keep the camera in front of the console fascia. */
  for(unsigned i=0;i<COUNT(stations);i++)
    if(abs32(x-stations[i][0])<(i==2?1560:1000)&&
       abs32(z-stations[i][1])<(i==2?1000:1560))return 1;
  for(unsigned i=0;i<GUARDS;i++)
    if(s.bot[i].hp&&body(i,s.bot[i].x-x,s.bot[i].z-z))return 1;
  for(uint32_t i=0;i<wall_count();i++){
    const int32_t *r=solids[i];
    if(overlaps_obstacle(x,z,r[0],r[1],r[2],r[3]))return 1;
  }
  return 0;
}
static int molten(void){
  for(unsigned i=0;i<COUNT(metal);i++){
    const int32_t *r=metal[i];
    if(s.x>=r[0]&&s.x<=r[1]&&s.z>=r[2]&&s.z<=r[3])return 1;
  }
  return 0;
}
/* Segment vs AABB using the rectangle axes and segment normal. Products
 * exceed 32 bits across the complex. Grazing the wall blocks both rays. */
static int clear(int32_t x,int32_t z){
  int64_t dx=x-s.x,dz=z-s.z;
  for(uint32_t i=0;i<wall_count();i++){
    const int32_t *r=solids[i];
    if((s.x<r[0]&&x<r[0])||(s.x>r[1]&&x>r[1])||
       (s.z<r[2]&&z<r[2])||(s.z>r[3]&&z>r[3]))continue;
    int64_t d=dx*(r[2]+r[3]-2*s.z)-dz*(r[0]+r[1]-2*s.x);
    if((d<0?-d:d)<=(dx<0?-dx:dx)*(r[3]-r[2])+
                       (dz<0?-dz:dz)*(r[1]-r[0]))return 0;
  }
  return 1;
}
static int within(int32_t x,int32_t z,int32_t r){
  int64_t dx=x-s.x,dz=z-s.z;
  return dx*dx+dz*dz<=(int64_t)r*r;
}
static unsigned station(void){
  for(unsigned i=0;i<COUNT(stations);i++)
    if(within(stations[i][0],stations[i][1],2200))return i+1;
  return 0;
}
static void position(unsigned i){
  Machine *m=&s.bot[i];
  /* A committed shot holds its origin and its aim point. */
  if(m->charge||!m->hp)return;
  int32_t t=(int32_t)(s.tick%360);
  int32_t offset=(90-abs32((t+90)%360-180))*rail[i][3]/90;
  /* Counter-traverse the Warden so its escort does not mask it for
   * an entire sweep when viewed through the blast door. */
  if(i==WARDEN)offset=-offset;
  int32_t x=rail[i][0]+((i==1||i==2)?0:offset);
  int32_t z=rail[i][1]+((i==1||i==2)?offset:0);
  if(s.tick){
    x=m->x+clamp(x-m->x,-20,20);
    z=m->z+clamp(z-m->z,-20,20);
  }
  if(!body(i,x-s.x,z-s.z)){m->x=x;m->z=z;}
}
void fd_reset(void){
  s.x=s.yaw=s.pitch=0;s.z=8000;
  s.tick=s.pumps=s.heat=s.jammed=s.shots=s.fired=s.result=s.event_tick=0;
  s.hurt=s.finished=s.gate=s.damage=s.hit_id=0;s.hp=100;
  for(unsigned i=0;i<GUARDS;i++){
    Machine *m=&s.bot[i];
    m->charge=0;m->lock_x=m->lock_z=0;m->hp=(uint32_t)rail[i][2];
    position(i);
  }
}
/* Return nearest intersected eye-height core, one based. */
static unsigned aim(void){
  int32_t sn=sin_deci(s.yaw),cs=cos_deci(s.yaw);
  int32_t best=180000001;
  unsigned id=0;
  for(unsigned i=0;i<GUARDS;i++){
    const Machine *m=&s.bot[i];
    if(!m->hp)continue;
    int32_t dx=m->x-s.x,dz=m->z-s.z,r=i==WARDEN?1090:700;
    int32_t along=dx*sn-dz*cs,side=dx*cs+dz*sn;
    if(along<=0||along>=best||abs32(side)>r*10000)continue;
    if((int64_t)along*abs32(sin_deci(s.pitch))>(int64_t)r*10000*cos_deci(s.pitch))continue;
    if(clear(m->x,m->z)){best=along;id=i+1;}
  }
  return id;
}
static void event(unsigned code){s.result=code;s.event_tick=s.tick;}
static void fire(void){
  if(s.jammed||(s.shots&&s.tick-s.fired<10))return;
  s.fired=s.tick;s.shots++;
  s.heat+=210;
  if(s.heat>=1000){s.heat=1000;s.jammed=1;}
  s.hit_id=aim();
  if(!s.hit_id){event(s.jammed?OVERHEAT:NONE);return;}
  Machine *m=&s.bot[s.hit_id-1];
  if(s.hit_id==WARDEN+1&&s.bot[ESCORT].hp){event(SHIELD);return;}
  m->hp--;
  if(!m->hp)m->charge=0;
  event(m->hp?HIT:KILL);
}
static void use(void){
  unsigned n=station();
  if(!n)return;
  if(n<3){
    unsigned bit=1u<<(n-1);
    if(s.pumps&bit)return;
    if(s.bot[0].hp||s.bot[n].hp){event(DENIED);return;}
    s.pumps|=bit;s.hp=100;s.heat=s.jammed=0;
    event(PUMP);
  }else if(s.pumps==BOTH&&!s.bot[ESCORT].hp&&!s.bot[WARDEN].hp){
    s.finished=s.tick;event(CAST);
  }else event(DENIED);
}
static void damage(uint32_t amount,uint32_t cause){
  if(s.hurt&&s.tick-s.hurt<27)return;
  s.hp=amount>=s.hp?0:s.hp-amount;
  s.hurt=s.tick;s.damage=cause;
}
static void attack(unsigned i){
  Machine *m=&s.bot[i];
  if(!m->hp)return;
  if(m->charge){
    if(--m->charge==0 && within(m->lock_x,m->lock_z,i==WARDEN?1650:1170)
       &&clear(m->x,m->z))damage(i==WARDEN?26:16,i+1);
    return;
  }
  if(i==WARDEN&&s.bot[ESCORT].hp)return;
  uint32_t period=i==WARDEN?130u:180u;
  if(s.tick%period==65u && within(m->x,m->z,i==WARDEN?18000:13800)&&clear(m->x,m->z)){
    m->charge=i==WARDEN?48:60;
    m->lock_x=s.x;m->lock_z=s.z;
  }
}
int32_t fd_step(const uint8_t *p,uint32_t n){
  if(!p)return P1_ERR_NULL;
  if(n!=8)return P1_ERR_LENGTH;
  uint32_t f=p[0];
  int32_t yaw=read_i16(p+1),pitch=read_i16(p+3);
  if((f&128)||p[5]||p[6]||p[7]||abs32(yaw)>300||abs32(pitch)>300||
     s.tick==UINT32_MAX)return P1_ERR_RECORD;
  if(!s.hp||s.finished)return P1_OK;
  s.tick++;
  s.yaw=(s.yaw+yaw+5400)%3600-1800;s.pitch=clamp(s.pitch+pitch,-800,800);
  int32_t forward=!!(f&P1_FORWARD)-!!(f&P1_BACK),right=!!(f&P1_RIGHT)-!!(f&P1_LEFT);
  int32_t speed=(f&FD_FOCUS)?50:100;
  if(forward&&right)speed=speed*707/1000;
  int32_t sn=sin_deci(s.yaw),cs=cos_deci(s.yaw);
  int32_t x=s.x+(forward*sn+right*cs)*speed/10000;
  int32_t z=s.z+(right*sn-forward*cs)*speed/10000;
  if(!solid(x,s.z))s.x=x;
  if(!solid(s.x,z))s.z=z;
  if(s.pumps==BOTH && s.gate<60)s.gate++;
  for(unsigned i=0;i<GUARDS;i++)position(i);
  s.heat=s.heat>9?s.heat-9:0;
  if(s.heat<=200)s.jammed=0;
  if(f&P1_FIRE)fire();
  if(f&FD_USE)use();
  if(!s.finished){
    if(molten())damage(12,6);
    for(unsigned i=0;i<GUARDS;i++)attack(i);
  }
  return P1_OK;
}
int32_t fd_write(uint8_t *p,uint32_t n){
  if(!p)return P1_ERR_NULL;
  if(n<FD_SIZE)return P1_ERR_BUFFER;
  const uint32_t words[]={s.tick,(uint32_t)s.x,(uint32_t)s.z,(uint32_t)s.yaw,
    (uint32_t)s.pitch,s.hp,s.pumps,s.heat,s.jammed,s.shots,s.fired,s.result,
    s.event_tick,s.hurt,s.finished,s.gate,s.damage,s.hit_id,station(),aim(),(uint32_t)molten()};
  p[0]='F';p[1]='D';p[2]='S';p[3]='1';
  for(unsigned i=0;i<COUNT(words);i++)write_u32(p+4+4*i,words[i]);
  for(unsigned i=0;i<GUARDS;i++){
    const Machine *m=&s.bot[i];
    uint8_t *q=p+88+i*24;
    write_u32(q,(uint32_t)m->x);write_u32(q+4,(uint32_t)m->z);
    write_u32(q+8,m->hp);write_u32(q+12,m->charge);
    write_u32(q+16,(uint32_t)m->lock_x);write_u32(q+20,(uint32_t)m->lock_z);
  }
  return P1_OK;
}

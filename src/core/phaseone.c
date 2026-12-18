/* Copyright 2026 QSOL-IMC. Apache-2.0. Portable, integer-only simulation. */
#include "phaseone.h"
#include "fixed.h"
static struct {
  uint32_t tick;
  int32_t x;
  int32_t z;
  int32_t yaw;
  int32_t pitch;
  uint32_t target_alive;
  uint32_t score;
} state;
static uint8_t input_host[P1_INPUT_SIZE];
static uint8_t output_host[P1_STATE_SIZE];
static int collides(int32_t x,int32_t z) {
  /* XZ footprints of the rendered block, left pillar and right pillar (mm). */
  return overlaps_obstacle(x,z,1000,2500,-2000,1000) ||
         overlaps_obstacle(x,z,-5400,-4900,-2000,-1500) ||
         overlaps_obstacle(x,z,4900,5400,2600,3100);
}
uint32_t phaseone_abi_version(void) {return P1_ABI_VERSION;}
int32_t phaseone_require_abi(uint32_t version) {
  return version==P1_ABI_VERSION?P1_OK:P1_ERR_VERSION;
}
int32_t phaseone_reset(uint32_t seed) {
  (void)seed;
  state.tick=0;
  state.x=0;
  state.z=4500;
  state.yaw=0;
  state.pitch=0;
  state.target_alive=1;
  state.score=0;
  return P1_OK;
}
int32_t phaseone_step(const uint8_t *record,uint32_t length) {
  if(!record)return P1_ERR_NULL;
  if(length!=P1_INPUT_SIZE)return P1_ERR_LENGTH;
  uint32_t flags=record[0];
  int32_t dyaw=read_i16(record+1), dpitch=read_i16(record+3);
  if((flags&~31u)||record[5]||record[6]||record[7]||
     abs32(dyaw)>300||abs32(dpitch)>300)return P1_ERR_RECORD;
  if(state.tick==0xffffffffu)return P1_ERR_RECORD;
  int32_t yaw=state.yaw+dyaw;
  yaw=((yaw+1800)%3600+3600)%3600-1800;
  state.yaw=yaw;
  state.pitch=clamp(state.pitch+dpitch,-800,800);
  int32_t forward=(int32_t)((flags&P1_FORWARD)!=0)-
                  (int32_t)((flags&P1_BACK)!=0);
  int32_t strafe=(int32_t)((flags&P1_RIGHT)!=0)-
                 (int32_t)((flags&P1_LEFT)!=0);
  int32_t step=forward&&strafe?71:100;
  int32_t sinyaw=sin_deci(yaw), cosyaw=cos_deci(yaw);
  int32_t dx=(forward*sinyaw+strafe*cosyaw)*step/10000;
  int32_t dz=(-forward*cosyaw+strafe*sinyaw)*step/10000;
  int32_t next_x=clamp(state.x+dx,-6250,6250);
  if(!collides(next_x,state.z))state.x=next_x;
  int32_t next_z=clamp(state.z+dz,-6250,6250);
  if(!collides(state.x,next_z))state.z=next_z;
  if((flags&P1_FIRE)&&state.target_alive) {
    int32_t tx=-state.x, tz=-4000-state.z;
    int32_t dot=tx*sinyaw-tz*cosyaw;
    int32_t cross=tx*cosyaw+tz*sinyaw;
    int32_t dist2=tx*tx+tz*tz;
    if(dot>0 && abs32(state.pitch)<=60 &&
       (int64_t)abs32(cross)*100<=(int64_t)dot*9 &&
       dist2<=100000000) {
      state.target_alive=0;
      state.score++;
    }
  }
  state.tick++;
  return P1_OK;
}
uint32_t phaseone_state_size(void) {return P1_STATE_SIZE;}
int32_t phaseone_serialize_state(uint8_t *out,uint32_t capacity) {
  if(!out)return P1_ERR_NULL;
  if(capacity<P1_STATE_SIZE)return P1_ERR_BUFFER;
  out[0]='P';out[1]='1';out[2]='S';out[3]='1';
  write_u32(out+4,state.tick);
  write_u32(out+8,(uint32_t)state.x);
  write_u32(out+12,(uint32_t)state.z);
  write_u32(out+16,(uint32_t)state.yaw);
  write_u32(out+20,(uint32_t)state.pitch);
  write_u32(out+24,state.target_alive);
  write_u32(out+28,state.score);
  return P1_OK;
}
uint32_t phaseone_input_ptr(void) {return (uint32_t)(uintptr_t)input_host;}
uint32_t phaseone_state_ptr(void) {return (uint32_t)(uintptr_t)output_host;}

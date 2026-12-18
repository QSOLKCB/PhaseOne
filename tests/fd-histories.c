/* Copyright 2026 QSOL-IMC. Apache-2.0. Determinism and invariant stress. */
#include "../src/core/foundry.h"
#include <stdio.h>
#include <string.h>

static uint32_t random_word(uint32_t *seed){
  *seed=*seed*1664525u+1013904223u;
  return *seed;
}
static uint32_t word(const uint8_t *p){
  return p[0]+256u*p[1]+65536u*p[2]+16777216u*p[3];
}
static int32_t signed_word(const uint8_t *p){
  uint32_t v=word(p);
  return v<=INT32_MAX?(int32_t)v:-1-(int32_t)(UINT32_MAX-v);
}
static int history(uint32_t seed,int compare){
  static uint8_t snapshots[300][FD_SIZE];
  uint8_t s[FD_SIZE],p[8]={0};
  uint32_t pumps=0;
  fd_reset();
  for(unsigned i=0;i<300;i++){
    if(i%12==0)p[0]=(uint8_t)(random_word(&seed)>>25);
    if(i==0)p[0]=P1_FIRE;
    for(int j=1;j<=3;j+=2){
      uint16_t angle=i==0?0:(uint16_t)((int32_t)(random_word(&seed)%121u)-60);
      p[j]=(uint8_t)angle;p[j+1]=(uint8_t)(angle>>8);
    }
    if(fd_step(p,sizeof p)||fd_write(s,sizeof s))return 1;
    int32_t x=signed_word(s+8),z=signed_word(s+12),pitch=signed_word(s+20);
    if(word(s+4)!=i+1||x< -27000||x>27000||z< -30000||z>10000||
       pitch< -800||pitch>800)return 2;
    if(word(s+24)>100||word(s+32)>1000||word(s+64)>60)return 3;
    if((word(s+28)&pumps)!=pumps||word(s+28)>3)return 4;
    pumps=word(s+28);
    if(pumps<3&&(z< -10000||word(s+64)!=0))return 6;
    for(unsigned j=0;j<5;j++)
      if(word(s+96+24*j)>(uint32_t)fd_layout(3,j,2)||word(s+100+24*j)>60)return 7;
    if(compare){
      if(memcmp(s,snapshots[i],sizeof s))return 5;
    }else memcpy(snapshots[i],s,sizeof s);
  }
  return 0;
}
int main(void){
  for(uint32_t seed=1;seed<=1000;seed++){
    for(int pass=0;pass<2;pass++){
      int rc=history(seed,pass);
      if(rc){fprintf(stderr,"seed %u pass %d check %d\n",seed,pass,rc);return rc;}
    }
  }
  puts("1000 seeded histories x 300 ticks, repeated byte-for-byte");
  return 0;
}

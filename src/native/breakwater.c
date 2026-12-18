/* Copyright 2026 QSOL-IMC. Apache-2.0. Fixed eight-byte record replay. */
#ifdef FOUNDRY
#include "../core/foundry.h"
#define MAGIC "FDT1"
#define SIZE FD_SIZE
#define reset fd_reset
#define step fd_step
#define serialize fd_write
#else
#define MAGIC "BWT1"
#define SIZE BW_BYTES
#define reset bw_reset
#define step bw_step
#define serialize bw_write
#include "../core/breakwater.h"
#endif
#include <stdio.h>
#include <string.h>

int main(int argc,char **argv) {
  if(argc!=3)return 2;
  FILE *in=fopen(argv[1],"rb");
  if(!in)return 2;
  uint8_t r[8],out[SIZE];
  if(fread(r,1,8,in)!=8||memcmp(r,MAGIC,4))return 2;
  uint32_t ticks=r[4]+256u*r[5]+65536u*r[6]+16777216u*r[7];
  if(ticks>100000)return 2;
  FILE *dst=fopen(argv[2],"wb");
  if(!dst)return 2;
  reset();
  for(uint32_t i=0;i<=ticks;i++){
    if(i && (fread(r,1,8,in)!=8||step(r,8)!=0)){
      fprintf(stderr,"invalid " MAGIC " record %u\n",i);
      return 1;
    }
    if(serialize(out,sizeof out)||fwrite(out,1,sizeof out,dst)!=sizeof out)return 1;
  }
  if(fgetc(in)!=EOF||ferror(in)||fclose(in)||fclose(dst))return 1;
  return 0;
}

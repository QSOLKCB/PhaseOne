/* Copyright 2026 QSOL-IMC. Apache-2.0. BWT1 replay. */
#include "../core/breakwater.h"
#include <stdio.h>
#include <string.h>

int main(int argc,char **argv) {
  if(argc!=3)return 2;
  FILE *in=fopen(argv[1],"rb");
  if(!in)return 2;
  uint8_t r[8],out[BW_BYTES];
  if(fread(r,1,8,in)!=8||memcmp(r,"BWT1",4))return 2;
  uint32_t ticks=r[4]+256u*r[5]+65536u*r[6]+16777216u*r[7];
  if(ticks>100000)return 2;
  FILE *dst=fopen(argv[2],"wb");
  if(!dst)return 2;
  bw_reset();
  for(uint32_t i=0;i<=ticks;i++){
    if(i && (fread(r,1,8,in)!=8||bw_step(r,8)!=0)){
      fprintf(stderr,"invalid BWT1 record %u\n",i);
      return 1;
    }
    if(bw_write(out,sizeof out)||fwrite(out,1,sizeof out,dst)!=sizeof out)return 1;
  }
  if(fgetc(in)!=EOF||ferror(in)||fclose(in)||fclose(dst))return 1;
  return 0;
}

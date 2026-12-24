/* Raw little endian input frames and canonical state streams. */
#include "../core/rainline.h"
#include <stdio.h>
#include <stdlib.h>

int main(int argc,char **argv){
    if(argc<2||argc>4)return 2;
    uint32_t seed=(uint32_t)strtoul(argv[1],NULL,10);
    if(argc==4){
        rn_init(seed);
        return fwrite(rn_tile(atoi(argv[2]),atoi(argv[3])),4,TILE_WORDS,stdout)==TILE_WORDS?0:1;
    }
    if(argc==3){
        int i=atoi(argv[2]);
        if(i<0||i>=5)return 2;
        rn_land(seed,i);
        uint8_t *map=rn_map(),*n=map+4*(GRID+SIDE);
        size_t len=(GRID+SIDE+1+3*(n[0]+256*n[1]))*4;
        return fwrite(map,1,len,stdout)==len?0:1;
    }
    rn_init(seed);
    for(;;){
        uint8_t b[16];
        int a[8];
        size_t n=fread(b,1,sizeof b,stdin);
        if(!n&&feof(stdin))return 0;
        if(n!=sizeof b){fprintf(stderr,"Incomplete Rainline input\n");return 1;}
        for(int i=0;i<8;i++){
            int v=b[2*i]+256*b[2*i+1];
            a[i]=v>32767?v-65536:v;
        }
        rn_step(a[0],a[1],a[2],a[3],a[4],a[5],a[6],a[7]);
        if(fwrite(rn_state(),4,WORDS,stdout)!=WORDS)return 1;
    }
}

/* PhaseOne · Rainline · Godot pipe transport. All simulation is in rainline.c. */
#include "rainline.h"
#include <stdio.h>
#include <stdlib.h>

int main(int argc,char **argv){
    if(argc!=2)return 2;
    uint32_t seed=(uint32_t)strtoul(argv[1],NULL,10);
    for(;;){
        int op=getchar(),ok=1;
        if(op==EOF)return ferror(stdin)?1:0;
        if(op=='R')rn_init(seed);
        else if(op=='L'){
            if(fread(rn_state(),4,WORDS,stdin)!=WORDS)return 1;
            ok=rn_load();
        }else if(op=='T'){
            unsigned char b[16];
            int a[8];
            if(fread(b,1,sizeof b,stdin)!=sizeof b)return 1;
            for(int i=0;i<8;i++){
                int v=b[2*i]+256*b[2*i+1];
                a[i]=v>32767?v-65536:v;
            }
            rn_step(a[0],a[1],a[2],a[3],a[4],a[5],a[6],a[7]);
        }else return 2;
        if(putchar(ok)==EOF||fwrite(rn_state(),4,WORDS,stdout)!=WORDS||fflush(stdout))return 1;
    }
}

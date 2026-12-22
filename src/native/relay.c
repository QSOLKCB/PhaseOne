/* QSOL-IMC · Apache-2.0. stdin = width, height, heading, grid and 6-byte inputs. */
#include "../core/relay.h"
#include <stdio.h>
int main(void) {
    int w=getchar(),h=getchar(),d=getchar();
    if(w<5||w>48||h<3||h>32)return 1;
    size_t size=(size_t)(w*h);
    if(fread(rl_layout(),1,size,stdin)!=size||!rl_load(w,h,d))return 1;
    for(;;){
        if(fwrite(rl_output(),1,24,stdout)!=24)return 2;
        size_t n=fread(rl_input(),1,6,stdin);
        if(!n)return ferror(stdin)||fflush(stdout)!=0;
        if(n!=6)return 1;
        rl_step();
    }
}

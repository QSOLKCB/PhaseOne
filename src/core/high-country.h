/* Rainline high country · QSOL-IMC · Apache-2.0
 * Private implementation included by rainline.c. Grid indices are global,
 * including the one-sample halo shared by neighbouring tile normals. */
static uint32_t basin;
static uint8_t tile[TILE_WORDS*4];

static int floor_div(int a,int b){return a/b-(a%b<0);}
static int mix_i(int a,int b,int t){return a+(b-a)*clip(t,0,1000)/1000;}

/* Two perennial streams. Positive lattice offset keeps noise continuous
 * through zero. Outside the stations their bends widen into the ranges. */
static int river(int j,int side){
    int z=j+4096;
    uint32_t h=basin+(side>0?117u:359u);
    int swing=2400+clip(abs_i(j)-64,0,120)*38;
    return side*(12200+noise(h,0,z,32)*swing/1000+noise(h+7,0,z,8)/2);
}

static int vertex(int i,int j){
    int x=i+4096,z=j+4096;
    int road=abs_i(i*400-rn_road(j*400));
    int edge=road-1650, end=abs_i(j)*400-22500;
    if(end>edge)edge=end;
    int base=noise(basin+41,0,clip(j+64,0,128),16)/2;
    if(edge<=0)return base;

    int bank=abs_i(i*400-river(j,i<0?-1:1));
    int width=920+noise(basin+53,x,z,16)/4;
    int shore=bank-width;
    if(shore<=0)return -670+clip(shore+400,0,400)*70/400;

    /* Warp the ridge axes before folding the octave fields. Cut channels
     * after shaping the peaks so water stays level across tile boundaries. */
    int u=x+noise(basin+97,x,z,32)/130;
    int v=z+noise(basin+23,x,z,64)/110;
    int ridge=1000-abs_i(noise(basin+12,u,v,32));
    int spur=1000-abs_i(noise(basin+31,u,v,13));
    int detail=noise(basin+67,x,z,4)+noise(basin+77,x,z,2)/2;
    int uplift=clip((abs_i(i)-35)*17+(abs_i(j)-90>0?(abs_i(j)-90)*14:0),0,1000);
    int mass=clip(720+noise(basin+14,x,z,64)/2,160,1100);
    int alpine=mass*(2700+ridge*ridge/90+spur*3+detail/2)/1000;
    int foot=490+noise(basin+19,x,z,16)/2+detail/8;
    int h=mix_i(foot,alpine,uplift);
    int floodplain=mix_i(-600,90+detail/10,shore/3);
    h=mix_i(floodplain,h, (shore-900)/12);
    return mix_i(base,h,edge/4);
}
int rn_height(int x,int z){
    int i=floor_div(clip(x,-300000,300000),400);
    int j=floor_div(clip(z,-300000,300000),400);
    int u=clip(x,-300000,300000)-400*i,v=clip(z,-300000,300000)-400*j;
    int a,b,c,d;
    if(i>=-64&&i<64&&j>=-64&&j<64){
        int *p=height+(i+64)+SIDE*(j+64);
        a=p[0];b=p[1];c=p[SIDE];d=p[SIDE+1];
    }else{
        a=vertex(i,j);b=vertex(i+1,j);c=vertex(i,j+1);d=vertex(i+1,j+1);
    }
    if(u+v<=400)return a+((b-a)*u+(c-a)*v)/400;
    return d+((c-d)*(400-u)+(b-d)*(400-v))/400;
}

/* Four banks and two high passes. Exclude the immediate muster area
 * from vegetation and boulders, independent of current enemy positions. */
static void post(int group,int *x,int *z){
    static const int rows[]={49,-31,-95,113,62,-73};
    int side=group%2?-1:1,j=rows[group];
    *z=j*400;
    *x=group<4?river(j,side)+side*2250:side*38600;
}
static int scatter(int i,int j,int *p){
    uint32_t r=hash(basin+(uint32_t)i*747796405u+(uint32_t)j*2891336453u);
    int x=i*800+100+(int)(r%601),z=j*800+100+(int)((r>>10)%601);
    if(abs_i(z)<24000&&abs_i(x-rn_road(z))<1950)return 0;
    int grove=noise(basin+9,i+4096,j+4096,7);
    int chance=(int)(hash(r)%100);
    if(chance>clip(40+grove/13,8,88))return 0;
    for(int g=0;g<6;g++){
        int a,b;post(g,&a,&b);
        if(abs_i(x-a)<830&&abs_i(z-b)<830)return 0;
    }
    int y=rn_height(x,z);
    if(y< -590)return 0;
    int rock=chance<8||y>7000+grove||y< -380;
    if(rock&&chance>=12)return 0;
    p[0]=rock?1+(int)(r%3):0;p[1]=x;p[2]=z;p[3]=y;
    p[4]=rock?100:76+(int)((r>>20)%96);
    return 1;
}

/* Canonical tile packet. 35² cm heights, 33 pairs of river centres,
 * count, then up to 256 (kind, x, z, y, scale percent) records. */
uint8_t *rn_tile(int tx,int tz){
    int i=clip(tx,-21,20)*32,j=clip(tz,-21,20)*32,n=0;
    for(int v=-1;v<=33;v++)for(int u=-1;u<=33;u++)
        put(tile+4*n++,vertex(i+u,j+v));
    for(int v=0;v<=32;v++)for(int side=-1;side<=1;side+=2)
        put(tile+4*n++,river(j+v,side));
    int at=n++,used=0,p[5];
    for(int v=0;v<16;v++)for(int u=0;u<16;u++){
        if(!scatter(i/2+u,j/2+v,p))continue;
        for(int k=0;k<5;k++)put(tile+4*n++,p[k]);
        used++;
    }
    put(tile+4*at,used);
    while(n<TILE_WORDS)put(tile+4*n++,0);
    return tile;
}

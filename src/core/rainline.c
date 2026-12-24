/* Rainline · QSOL-IMC · Apache-2.0. Integer simulation at 60 Hz. */
#include "rainline.h"
#include "rainline-world.h"

static int s[WORDS], height[GRID], spine[SIDE], props[MAX_PROPS][3], count;
static uint32_t seed;
static uint8_t state[WORDS*4], terrain[MAP_WORDS*4];
static const int caps[]={6,4,12,5,8,10,7,9,3}, reserves[]={30,16,36,15,24,30,21,27,9};
static const int delay[]={13,28,10,31,19,11,23,14,57}, power[]={1,2,1,2,1,1,2,1,4};
static const int reach[]={3200,1900,3600,2400,4800,2100,3900,4300,8500};
static const int rise[]={100,135,145}, life[]={2,3,5};
static int abs_i(int x){return x<0?-x:x;}
static int clip(int n,int lo,int hi){return n<lo?lo:n>hi?hi:n;}
static int dist(int x,int z){
    uint64_t n=(uint64_t)((int64_t)x*x+(int64_t)z*z),r=0;
    for(uint64_t b=UINT64_C(1)<<40;b;b>>=2){
        if(n>=r+b){n-=r+b;r=(r>>1)+b;}else r>>=1;
    }
    return (int)r;
}
static void put(uint8_t *p,int n){
    for(int i=0;i<4;i++) p[i]=(uint8_t)((uint32_t)n>>(8*i));
}
static uint32_t hash(uint32_t a){
    a^=a>>16;a*=0x7feb352du;a^=a>>15;a*=0x846ca68bu;
    return a^(a>>16);
}
static int noise(uint32_t h,int x,int z,int size){
    uint32_t a=h+(uint32_t)(x/size)+257u*(uint32_t)(z/size);
    int v[4],u=x%size,w=z%size;
    for(int i=0;i<4;i++)v[i]=(int)(hash(a+(i&1)+257u*(i>>1))%2001)-1000;
    return ((v[0]*(size-u)+v[1]*u)*(size-w)+(v[2]*(size-u)+v[3]*u)*w)/(size*size);
}
int rn_road(int z){
    int a=clip(z,-25600,25599)+25600,i=a/400;
    return spine[i]+(spine[i+1]-spine[i])*(a%400)/400;
}
#include "high-country.h"
static void add(int kind,int x,int z){
    props[count][0]=kind;props[count][1]=x;props[count][2]=z;count++;
}
/* Props 0..2 are transmitters. 3 is extraction, 4..6 are supply cases.
 * Clear a 28 m corridor around the route and flatten it through each post. */
void rn_land(uint32_t key,int site){
    uint32_t h=hash(key+(uint32_t)site*0x9e3779b9u);
    basin=h;
    int anchors[5]={0};
    for(int i=1;i<=3;i++)anchors[i]=((int)(hash(h+i)%101)-50)*100;
    for(int j=0;j<SIDE;j++){
        int t=clip(j-10,0,107),k=t/27,u=clip(t%27-6,0,15);
        spine[j]=anchors[k]+(anchors[k+1]-anchors[k])*u/15;
    }
    for(int j=0;j<SIDE;j++)for(int i=0;i<SIDE;i++)
        height[i+SIDE*j]=vertex(i-64,j-64);
    count=0;
    for(int i=0;i<3;i++)add(7,anchors[3-i]+500,(1-i)*10800);
    add(8,0,-21600);
    for(int i=0;i<3;i++)add(9,anchors[3-i]-500,(1-i)*10800+900);
    for(int i=0;i<3;i++){
        int x=anchors[3-i],z=(1-i)*10800;
        add(5,x-1000,z-400);add(6,x+1050,z-700);
        add(3,x-650,z+1550);add(2,x+800,z+1700);
    }
    add(5,-900,20200);add(6,960,19700);
    for(int i=0;i<GRID;i++)put(terrain+4*i,height[i]);
    for(int i=0;i<SIDE;i++)put(terrain+4*(GRID+i),spine[i]);
    put(terrain+4*(GRID+SIDE),count);
    for(int i=0;i<count;i++)for(int j=0;j<3;j++)
        put(terrain+4*(GRID+SIDE+1+3*i+j),props[i][j]);
}
uint8_t *rn_map(void){return terrain;}
uint8_t *rn_state(void){
    for(int i=0;i<WORDS;i++)put(state+i*4,s[i]);
    return state;
}
static int role(int site,int i){return i<9?roles[site][i]:i%3;}
static void deploy(void){
    for(int i=9;i<UNITS;i++){
        int *b=s+BOTS+i*STRIDE,x,z;
        post((i-9)/3,&x,&z);
        b[BX]=x+(i%3-1)*440;b[BZ]=z+(1-i%3)*330;
        b[HEALTH]=life[i%3];b[CLOCK]=55+15*(i%3);
        b[WIND]=b[LOCKX]=b[LOCKZ]=0;
    }
}
static void enter(int site){
    rn_land(seed,site);
    s[SITE]=site;s[X]=0;s[Z]=21600;deploy();s[STATUS]=PLAY;s[POWER]=s[CACHE]=s[DELAY]=0;
    for(int i=0;i<9;i++){
        int *b=s+BOTS+i*STRIDE;
        int z=10800-(i/3)*10800+(1-i%3)*970;
        b[BX]=rn_road(z)+(i%3-1)*340;b[BZ]=z;
        b[HEALTH]=life[roles[site][i]]+(site==4&&i==8?9:0);
        b[CLOCK]=45+7*i;b[WIND]=b[LOCKX]=b[LOCKZ]=0;
    }
}
void rn_init(uint32_t key){
    seed=key;
    for(int i=0;i<WORDS;i++)s[i]=0;
    s[HP]=100;
    for(int i=0;i<9;i++){s[MAG+i]=caps[i];s[STOCK+i]=reserves[i];}
    enter(0);
}
/* Validate bounds before installing a local checkpoint. No arbitrary pointers. */
int rn_load(void){
    int a[WORDS];
    for(int i=0;i<WORDS;i++){
        const uint8_t *p=state+i*4;
        if(p[3]!=0&&p[3]!=255)return 0;
        a[i]=p[0]+256*p[1]+65536*p[2]-(p[3]?16777216:0);
        if(i<BOTS&&i!=X&&i!=Z&&a[i]<0)return 0;
    }
    if(a[SITE]>=5||a[SLOT]>=9||a[STATUS]!=PLAY||a[POWER]>7||a[CACHE]>7||
       a[HP]<1||a[HP]>100||a[PASSES]>31||a[DELAY]>60||abs_i(a[X])>LIMIT||abs_i(a[Z])>LIMIT)return 0;
    /* Each sector consumes the pass earned at the previous arch. */
    static const int valid_masks[5][2]={{0,0},{1,5},{1,3},{7,7},{15,15}};
    if(a[PASSES]!=valid_masks[a[SITE]][0]&&a[PASSES]!=valid_masks[a[SITE]][1])return 0;
    for(int i=0;i<9;i++){
        if(a[MAG+i]>caps[i]||a[STOCK+i]>reserves[i]+15*caps[i])return 0;
    }
    for(int i=0;i<UNITS;i++){
        int *b=a+BOTS+i*STRIDE;
        for(int j=0;j<STRIDE;j++)if(abs_i(b[j])>LIMIT)return 0;
        int max_hp=life[role(a[SITE],i)]+(a[SITE]==4&&i==8?9:0);
        if(b[HEALTH]<0||b[HEALTH]>max_hp||b[WIND]<0||b[WIND]>76||b[CLOCK]<0||b[CLOCK]>160)return 0;
    }
    for(int i=0;i<WORDS;i++)s[i]=a[i];
    rn_land(seed,s[SITE]);
    return 1;
}
int rn_legacy(void){
    for(int i=LEGACY*4;i<WORDS*4;i++)state[i]=0;
    if(!rn_load())return 0;
    deploy();
    return 1;
}
static int blocked(int x,int y,int z,int margin){
    static const int width[]={25,113,113,94,195,310,130,49,0,0};
    static const int depth[]={25,105,105,75,45,260,130,49,0,0};
    static const int top[]={780,211,215,88,85,320,910,185,0,0};
    for(int i=0;i<count;i++){
        int k=props[i][0],u=abs_i(x-props[i][1]);
        if(k>=8||u>=width[k]+margin)continue;
        int v=abs_i(z-props[i][2]);
        if(v>=depth[k]+margin)continue;
        int dy=y-rn_height(props[i][1],props[i][2]);
        if(k==5&&dy<233&&u<90-margin)continue;
        if(k==5&&dy<275&&u<275-margin&&v<225-margin)continue;
        if(dy<top[k])return 1;
    }
    if(abs_i(z)<23500&&abs_i(x-rn_road(z))<1550)return 0;
    int p[5];
    for(int j=floor_div(z-150,800);j<=floor_div(z+150,800);j++)
        for(int i=floor_div(x-150,800);i<=floor_div(x+150,800);i++){
            if(!scatter(i,j,p))continue;
            int k=p[0];
            if(abs_i(x-p[1])<width[k]*p[4]/100+margin&&
               abs_i(z-p[2])<depth[k]*p[4]/100+margin&&y-p[3]<top[k]*p[4]/100)return 1;
        }
    return 0;
}
static int clear(int x,int y,int z,int dx,int dy,int dz){
    int n=dist(dx,dz)/45+1;
    for(int i=1;i<n;i++){
        int px=x+dx*i/n,pz=z+dz*i/n,py=y+dy*i/n;
        if(py<=rn_height(px,pz)||blocked(px,py,pz,0))return 0;
    }
    return 1;
}
static int near(int i){
    return dist(s[X]-props[i][1],s[Z]-props[i][2])<330;
}
static void use(void){
    for(int i=0;i<3;i++){
        int mask=1<<i;
        if(near(i)&&!(s[POWER]&mask)){s[POWER]|=mask;s[EVENT]=3;return;}
        if(near(4+i)&&!(s[CACHE]&mask)){
            s[CACHE]|=mask;s[HP]=clip(s[HP]+25,0,100);
            for(int j=0;j<9;j++)s[STOCK+j]+=caps[j];
            s[EVENT]=4;return;
        }
    }
    if(!near(3))return;
    for(int i=0;i<9;i++)if(s[BOTS+i*STRIDE+HEALTH]){s[EVENT]=5;return;}
    if(s[POWER]!=7){s[EVENT]=5;return;}
    s[PASSES]|=1<<s[SITE];
    s[STATUS]=s[SITE]==4?WON:LINKS;
}
static void shoot(int ax,int ay,int az,int pulse){
    int w=s[SLOT],nearest=pulse?351:reach[w]+1,target=-1;
    if(!pulse&&!s[MAG+w]){s[EVENT]=6;return;}
    if(!pulse)s[MAG+w]--;
    s[SHOTS]++;s[DELAY]=pulse?39:delay[w];s[EVENT]=1;
    int y=rn_height(s[X],s[Z])+162;
    for(int i=0;i<UNITS;i++){
        int *b=s+BOTS+STRIDE*i,k=role(s[SITE],i);
        if(!b[HEALTH]||abs_i(b[BX]-s[X])>8800||abs_i(b[BZ]-s[Z])>8800)continue;
        int dx=b[BX]-s[X],dz=b[BZ]-s[Z],dy=rn_height(b[BX],b[BZ])+rise[k]-y;
        int along=(dx*ax+dy*ay+dz*az)/10000;
        if(along<0||along>=nearest)continue;
        /* Foot to helmet, excluding aerials. Boss armour is scaled 1.45x. */
        int boss=s[SITE]==4&&i==8;
        int r=boss?99:(k==2?69:47);
        int above=rise[k]-dy+ay*along/10000;
        int crown=boss?308:(k==0?137:k==1?192:212);
        if(dist(dx-ax*along/10000,dz-az*along/10000)>r||above<0||above>crown)continue;
        if(clear(s[X],y,s[Z],dx,dy,dz)){nearest=along;target=i;}
    }
    if(target>=0){
        int *hp=s+BOTS+STRIDE*target+HEALTH;
        *hp=clip(*hp-(pulse?1:power[w]),0,14);
        s[HIT]=9;s[EVENT]=*hp?2:7;
    }
}
static void think(int i){
    int *b=s+BOTS+i*STRIDE,k=role(s[SITE],i);
    if(!b[HEALTH])return;
    int dx=s[X]-b[BX],dz=s[Z]-b[BZ],d=dist(dx,dz);
    if(b[CLOCK])b[CLOCK]--;
    if(d>3600){b[WIND]=0;return;}
    int y=rn_height(b[BX],b[BZ])+rise[k];
    if(!clear(b[BX],y,b[BZ],dx,rn_height(s[X],s[Z])+162-y,dz)){b[WIND]=0;return;}
    if(!k&&d>165){
        b[WIND]=0;
        int x=b[BX]+dx*7/d,z=b[BZ]+dz*7/d;
        if(!blocked(x,rn_height(x,z)+40,z,28)){b[BX]=x;b[BZ]=z;}
    }else if(b[WIND]){
        if(!--b[WIND]){
            if(k!=2||dist(b[LOCKX]-s[X],b[LOCKZ]-s[Z])<190){
                s[HP]=clip(s[HP]-(k==0?9:k==1?7:17),0,100);s[HURT]=20;
            }
            b[CLOCK]=80+40*k;
        }
    }else if(!b[CLOCK]){
        b[WIND]=36+20*k;b[LOCKX]=s[X];b[LOCKZ]=s[Z];
    }
}
/* World-space move and eye vectors scaled by 10000. Slots and links are 1-based. */
void rn_step(int dx,int dz,int ax,int ay,int az,int flags,int slot,int link){
    s[EVENT]=0;
    if(s[STATUS]==LINKS){
        int from=s[SITE];
        if(link>=1&&link<=2){
            int to=dest[from][link-1],need=requires[from][link-1];
            if(to>=0&&!(s[PASSES]&(1<<to))&&(s[PASSES]&need)==need)enter(to);
        }
        return;
    }
    if(s[STATUS]!=PLAY)return;
    if(s[TICK]<16000000)s[TICK]++;
    if(s[HIT])s[HIT]--;
    if(s[HURT])s[HURT]--;
    if(s[DELAY])s[DELAY]--;
    if(slot>0&&slot<=9)s[SLOT]=slot-1;
    dx=clip(dx,-10000,10000);dz=clip(dz,-10000,10000);
    int speed=(flags&SPRINT)?21:12,n=clip(dist(dx,dz),10000,15000);
    if(rn_height(s[X],s[Z])< -600)speed=speed*2/3;
    int x=clip(s[X]+dx*speed/n,-LIMIT,LIMIT),z=clip(s[Z]+dz*speed/n,-LIMIT,LIMIT);
    if(!blocked(x,rn_height(x,s[Z])+40,s[Z],30))s[X]=x;
    if(!blocked(s[X],rn_height(s[X],z)+40,z,30))s[Z]=z;
    int w=s[SLOT];
    if(!s[DELAY]){
        if(flags&RELOAD){
            int m=clip(caps[w]-s[MAG+w],0,s[STOCK+w]);
            if(m){s[MAG+w]+=m;s[STOCK+w]-=m;s[DELAY]=54;s[EVENT]=8;}
        }else if(flags&(FIRE|PULSE))shoot(clip(ax,-10000,10000),clip(ay,-10000,10000),clip(az,-10000,10000),flags&PULSE);
    }
    /* Walk through the opening or operate the arch at arm's reach.
     * Keep locked feedback in the hosts so we don't overwrite shot events. */
    if(flags&USE)use();
    else if(s[POWER]==7&&abs_i(s[X]-props[3][1])<=136&&abs_i(s[Z]-props[3][2])<=60){
        int ready=1;
        for(int i=0;i<9;i++)if(s[BOTS+i*STRIDE+HEALTH])ready=0;
        if(ready)use();
    }
    if(s[STATUS]==PLAY)for(int i=0;i<UNITS;i++)think(i);
    if(!s[HP])s[STATUS]=DEAD;
}

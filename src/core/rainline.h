/* Rainline · Apache-2.0. Coordinates in cm. Canonical little endian words. */
#ifndef RAINLINE_H
#define RAINLINE_H
#include <stdint.h>
enum { SIDE=129, GRID=SIDE*SIDE, MAX_PROPS=1200, MAP_WORDS=GRID+SIDE+1+MAX_PROPS*3 };
enum { TICK,X,Z,HP,SLOT,DELAY,SITE,PASSES,POWER,CACHE,STATUS,SHOTS,HIT,HURT,EVENT,
       MAG,STOCK=MAG+9,BOTS=STOCK+9,STRIDE=7,UNITS=27, LEGACY=BOTS+9*STRIDE, WORDS=BOTS+UNITS*STRIDE,
       LIMIT=204800, TILE_WORDS=35*35+66+1+256*5 };
enum { BX,BZ,HEALTH,CLOCK,WIND,LOCKX,LOCKZ };
enum { PLAY,LINKS,DEAD,WON };
enum { FIRE=1,RELOAD=2,PULSE=4,USE=8,SPRINT=16 };
void rn_init(uint32_t seed);
void rn_step(int dx,int dz,int ax,int ay,int az,int flags,int slot,int link);
int rn_height(int x,int z);
int rn_road(int z);
uint8_t *rn_state(void);
uint8_t *rn_map(void);
int rn_load(void);
int rn_legacy(void);
uint8_t *rn_tile(int tx,int tz);
void rn_land(uint32_t seed,int site);
#endif

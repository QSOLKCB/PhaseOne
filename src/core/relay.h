/* QSOL-IMC · Apache-2.0. Relay Lab ABI 1. */
#ifndef P1_RELAY_H
#define P1_RELAY_H
#include <stdint.h>
uint8_t *rl_layout(void); /* 48 x 32 max, ASCII row major */
uint8_t *rl_input(void);  /* forward, right, turn in tenths of a degree, signed LE16 */
uint8_t *rl_output(void); /* tick, X, Z, yaw, mask, won as LE32 */
int rl_load(int width,int height,int heading);
int rl_clear(int x,int z);
void rl_reset(void);
void rl_step(void);
#endif

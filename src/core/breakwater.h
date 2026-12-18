/* Copyright 2026 QSOL-IMC. Apache-2.0. */
#ifndef BREAKWATER_H
#define BREAKWATER_H
#include "phaseone.h"
#define BW_BYTES 64u
#define BW_USE 32u
#define BW_FOCUS 64u
uint32_t bw_abi(void);
uint32_t bw_input(void);
uint32_t bw_output(void);
int32_t bw_layout(uint32_t index);
void bw_reset(void);
int32_t bw_step(const uint8_t *record, uint32_t length);
int32_t bw_write(uint8_t *out, uint32_t length);
#endif

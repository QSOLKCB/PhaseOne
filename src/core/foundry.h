/* Copyright 2026 QSOL-IMC. Apache-2.0. */
#ifndef FOUNDRY_H
#define FOUNDRY_H
#include "phaseone.h"
#define FD_SIZE 208u
#define FD_USE 32u
#define FD_FOCUS 64u

uint32_t fd_abi(void);
uint32_t fd_input(void);
uint32_t fd_output(void);
int32_t fd_layout(uint32_t group,uint32_t row,uint32_t field);
void fd_reset(void);
int32_t fd_step(const uint8_t *record,uint32_t length);
int32_t fd_write(uint8_t *out,uint32_t length);
#endif

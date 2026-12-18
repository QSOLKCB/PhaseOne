/* Copyright 2026 QSOL-IMC. Apache-2.0. Shared fixed-point host helpers. */
#ifndef P1_FIXED_H
#define P1_FIXED_H
#include <stdint.h>
/* Generated from round(sin(degrees) * 10000), degrees 0..90 inclusive.
 * Values are constants in both targets; the simulation performs NO FP math. */
static const int16_t sin_quadrant[91] = {
  0, 174, 349, 523, 698, 872, 1045, 1219, 1392, 1564,
  1736, 1908, 2079, 2250, 2419, 2588, 2756, 2924, 3090, 3256,
  3420, 3584, 3746, 3907, 4067, 4226, 4384, 4540, 4695, 4848,
  5000, 5150, 5299, 5446, 5592, 5736, 5878, 6018, 6157, 6293,
  6428, 6561, 6691, 6820, 6947, 7071, 7193, 7314, 7431, 7547,
  7660, 7771, 7880, 7986, 8090, 8192, 8290, 8387, 8480, 8572,
  8660, 8746, 8829, 8910, 8988, 9063, 9135, 9205, 9272, 9336,
  9397, 9455, 9511, 9563, 9613, 9659, 9703, 9744, 9781, 9816,
  9848, 9877, 9903, 9925, 9945, 9962, 9976, 9986, 9994, 9998,
  10000,
};
static void write_u32(uint8_t *out, uint32_t v) {
  out[0]=(uint8_t)v;
  out[1]=(uint8_t)(v>>8);
  out[2]=(uint8_t)(v>>16);
  out[3]=(uint8_t)(v>>24);
}
static int32_t clamp(int32_t v,int32_t lo,int32_t hi) {
  return v<lo?lo:(v>hi?hi:v);
}
static int32_t abs32(int32_t v) {return v<0?-v:v;}
static int32_t sin_degree(int32_t degree) {
  int32_t d=degree%360;
  if(d<0)d+=360;
  if(d<=90)return sin_quadrant[d];
  if(d<=180)return sin_quadrant[180-d];
  if(d<=270)return -sin_quadrant[d-180];
  return -sin_quadrant[360-d];
}
static int32_t sin_deci(int32_t ddeg) {
  int32_t d=ddeg%3600;
  if(d<0)d+=3600;
  int32_t whole=d/10;
  int32_t remainder=d%10;
  int32_t a=sin_degree(whole), b=sin_degree(whole+1);
  return a+(b-a)*remainder/10;
}
static int32_t cos_deci(int32_t ddeg) {return sin_deci(ddeg+900);}
static int32_t read_i16(const uint8_t *p) {
  uint32_t raw=(uint32_t)p[0]|((uint32_t)p[1]<<8);
  return raw>=32768u?(int32_t)raw-65536:(int32_t)raw;
}
static int overlaps_obstacle(int32_t x,int32_t z,int32_t min_x,int32_t max_x,
                             int32_t min_z,int32_t max_z) {
  const int32_t clearance_mm=250;
  return x>min_x-clearance_mm && x<max_x+clearance_mm &&
         z>min_z-clearance_mm && z<max_z+clearance_mm;
}
#endif

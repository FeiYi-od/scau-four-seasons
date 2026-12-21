// SPDX-License-Identifier: MIT
import {z} from 'zod'

const rgb=z.string().regex(/^#[a-f0-9]{6}$/i)
const part=z.strictObject({
  node:z.string().min(1).max(150),source:z.string().min(1).max(160).optional(),
  first:z.int().min(0).optional(),faces:z.int().positive().optional(),copies:z.int().positive().optional(),
  ink:rgb.optional(),kind:z.enum(['down','globe','tile']),
  reach:z.number().min(1).max(10).optional(),power:z.number().min(.02).max(8).optional()
})
export const lightingPlan=z.strictObject({
  schema:z.literal(1),sha256:z.string().regex(/^[a-f0-9]{64}$/),
  tint:rgb,day:z.number().min(0).max(1),pitch:z.number().min(.1).max(1),
  parts:z.array(part).min(1).max(256)
})

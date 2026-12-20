// SPDX-License-Identifier: MIT
// These exact schemas both describe and parse the CLI's read-only requests.
import {z} from 'zod'
import {limits,runLimits} from './contract'
import {PackSchema} from '../content/schema'

const point=PackSchema.shape.entities.element.shape.p
const mode=z.enum(['walk','ride','travel']).optional()
const target=z.union([z.strictObject({id:z.string().min(1)}),z.strictObject({point})])
export const probeSchema=z.strictObject({p:point,radius:z.number().positive().max(30).default(3)})
export const spaceSchema=z.discriminatedUnion('op',[
  z.strictObject({op:z.literal('describe'),point,mode}),
  z.strictObject({op:z.literal('trace'),from:point,to:point,mode}),
  z.strictObject({op:z.literal('route'),target,mode,from:point.optional()}),
  z.strictObject({op:z.literal('resolve'),target,mode,from:point.optional()})
])
export const command=z.record(z.string(),z.unknown())
export const chord=(budget:number)=>z.array(command).min(1).max(Math.min(limits.perTick,budget))
  .describe('Issue once in this order before the first tick. Mutually exclusive with cmd and reject.')
const ticks=z.int().positive().max(runLimits.interval).default(1)
export const runSchema=z.strictObject({version:z.string().optional(),steps:z.array(z.union([
  z.strictObject({cmd:command.optional(),ticks}),
  z.strictObject({cmds:chord(runLimits.commands),ticks})
])).max(runLimits.steps)})

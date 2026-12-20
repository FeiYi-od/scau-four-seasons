// SPDX-License-Identifier: MIT
import type {Entity} from '../../src/content/schema'
import kit from '../../content/packs/campus.kit.json'

export const rackEntities=new Map<string,Entity>(kit.entities.map(e=>[e.id,e as Entity]))

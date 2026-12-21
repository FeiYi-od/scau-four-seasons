// SPDX-License-Identifier: MIT
import type {InstancedMesh} from 'three'
import type {Vec} from '../../content/schema'

// Authored roots outlive draw-slot changes, but never the rendered mesh.
// Imported glTF extras are not a trusted source of survey identities.
export const branchRoots=new WeakMap<InstancedMesh,readonly Vec[]>()

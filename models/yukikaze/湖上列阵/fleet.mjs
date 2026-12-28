// SPDX-License-Identifier: MIT
import {Group, InstancedMesh, Matrix4} from 'three'

/**
 * Optional static overlay in the engine's metre-based, Y-up world space.
 * The caller owns the GLB. No asset requests or persistent state here.
 */
export function mountFleet(parent, ship, survey) {
  const group = new Group()
  group.name = 'Yukikaze.LakeFormation'
  group.visible = false
  const parts = []
  ship.updateWorldMatrix(true, true)
  const inverse = ship.parent ? ship.parent.matrixWorld.clone().invert() : new Matrix4()
  ship.traverseVisible(node => {
    if (!node.isMesh) return
    const mesh = new InstancedMesh(node.geometry, node.material, survey.maxCount)
    mesh.name = node.name
    mesh.castShadow = mesh.receiveShadow = true
    mesh.count = 0
    group.add(mesh)
    parts.push({mesh, local: inverse.clone().multiply(node.matrixWorld)})
  })
  parent.add(group)
  let disposed = false

  function hide() {
    group.visible = false
    for (const {mesh} of parts) mesh.count = 0
  }

  function show(key, mode = 'fit') {
    if (disposed) throw new Error('Fleet already disposed')
    const lake = survey.lakes.find(site => site.key === key)
    if (!lake || !['fit', 'actual'].includes(mode)) throw new RangeError('Unknown lake or size mode')
    const row = lake[mode]
    hide()
    if (!row) return null
    if (row.centers.length > survey.maxCount) throw new RangeError('Layout exceeds capacity')
    const world = new Matrix4()
    const anchors = row.centers.map(([x, z]) => new Matrix4()
      .makeRotationY(row.yaw)
      .multiply(new Matrix4().makeScale(row.scale, row.scale, row.scale))
      .setPosition(x, lake.level, z))
    for (const {mesh, local} of parts) {
      mesh.count = anchors.length
      anchors.forEach((matrix, i) => mesh.setMatrixAt(i, world.multiplyMatrices(matrix, local)))
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    }
    group.visible = true
    return row
  }

  function dispose() {
    if (disposed) return
    disposed = true
    hide()
    group.removeFromParent()
    for (const {mesh} of parts) mesh.dispose()
    group.clear()
    parts.length = 0
  }

  return {show, hide, dispose}
}

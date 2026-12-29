'use strict'
const { mkdirSync } = require('node:fs')
const { join, resolve } = require('node:path')
const { parseArgs } = require('node:util')
const { values } = parseArgs({ options: { out: { type: 'string' } } })
const folder = values.out ? resolve(values.out) : resolve(__dirname, '../../../Wushan-parts/tiga')
mkdirSync(folder, { recursive: true })
exports.output = name => join(folder, name)

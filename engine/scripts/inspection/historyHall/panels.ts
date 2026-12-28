// SPDX-License-Identifier: GPL-3.0-only
// Feed the production triangulation to the source attribution pass.
import {origin,east,south,courses} from '../../../src/view/historyHall/profile'
console.log(JSON.stringify({origin,east,south,panels:courses()}))

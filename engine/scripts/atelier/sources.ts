// SPDX-License-Identifier: MIT
// Compiled as a separate resource online and included in the offline workshop. Each generated action retains its own asset license.
import {stepLibrary,type StepSource} from '../../src/systems/clips/locomotion'
import ual from '../../src/systems/clips/ual.generated.json'
import style from '../../src/systems/clips/style100.generated.json'
import hold from '../../src/systems/clips/hold.generated.json'
export const sources=[{id:'hold',label:'HOLD',clips:hold},
  {id:'ual',label:'Quaternius',stance:'deep',clips:ual},
  {id:'style',label:'100STYLE',stance:'shallow',clips:style}] satisfies StepSource[]
export const steps=stepLibrary(sources)

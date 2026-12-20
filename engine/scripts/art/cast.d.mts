// SPDX-License-Identifier: MIT
import type {Catalogue} from '../../src/systems/characterDirectory'
export function shipCast(media:(path:string)=>string):Catalogue
export function compileCast(catalog:unknown,resolve:(id:string)=>{path:string;bytes:Buffer}):Catalogue
export function modelPath(id:string):string

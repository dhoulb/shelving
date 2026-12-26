import{u}from"./chunk-7t46gp2q.js";import{t}from"./chunk-qs63ddk9.js";function Td(e){console.error(e)}function si(e){return typeof Error.isError==="function"?Error.isError(e):e instanceof Error}function nt(e){return typeof e==="string"?e:u(e)&&typeof e.message==="string"?e.message:void 0}function ea(e,s=ea){let n=nt(e);if(n===void 0)throw new t("Message is required",{received:e,caller:s});return n}function _e(e){let s=ea(e,_e).split(`
`),n={};for(let o of s){let i=o.indexOf(": ");if(i>=0){let r=o.slice(0,i).trim(),c=o.slice(i+2).trim();if(!c.length)continue;if(Object.hasOwn(n,r))n[r]+=`
${c}`;else n[r]=c}else{let r=o.trim();if(!r.length)continue;if(Object.hasOwn(n,""))n[""]+=`
${r}`;else n[""]=r}}return n}function xd(e){let s=[];for(let[n,o]of Object.entries(e))for(let i of o.split(`
`)){let r=i.trim();if(!r.length)continue;s.push(n?`${n}: ${r}`:r)}return s.join(`
`)}function te(e,s){return`${e}: ${s.split(`
`).join(`
${e}: `)}`}
export{Td,si,nt,ea,_e,xd,te};

import{u}from"./chunk-h6ggb30g.js";import{t}from"./chunk-vwahqv0c.js";function $d(e){console.error(e)}function Ri(e){return typeof Error.isError==="function"?Error.isError(e):e instanceof Error}function it(e){return typeof e==="string"?e:u(e)&&typeof e.message==="string"?e.message:void 0}function Js(e,s=Js){let n=it(e);if(n===void 0)throw new t("Message is required",{received:e,caller:s});return n}function ve(e){let s=Js(e,ve).split(`
`),n={};for(let o of s){let i=o.indexOf(": ");if(i>=0){let r=o.slice(0,i).trim(),c=o.slice(i+2).trim();if(!c.length)continue;if(Object.hasOwn(n,r))n[r]+=`
${c}`;else n[r]=c}else{let r=o.trim();if(!r.length)continue;if(Object.hasOwn(n,""))n[""]+=`
${r}`;else n[""]=r}}return n}function jd(e){let s=[];for(let[n,o]of Object.entries(e))for(let i of o.split(`
`)){let r=i.trim();if(!r.length)continue;s.push(n?`${n}: ${r}`:r)}return s.join(`
`)}function ne(e,s){return`${e}: ${s.split(`
`).join(`
${e}: `)}`}
export{$d,Ri,it,Js,ve,jd,ne};

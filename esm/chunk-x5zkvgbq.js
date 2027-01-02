import{u}from"./chunk-ps7e761f.js";import{t}from"./chunk-qs63ddk9.js";function Md(e){console.error(e)}function xi(e){return typeof Error.isError==="function"?Error.isError(e):e instanceof Error}function nt(e){return typeof e==="string"?e:u(e)&&typeof e.message==="string"?e.message:void 0}function zs(e,s=zs){let n=nt(e);if(n===void 0)throw new t("Message is required",{received:e,caller:s});return n}function Le(e){let s=zs(e,Le).split(`
`),n={};for(let o of s){let i=o.indexOf(": ");if(i>=0){let r=o.slice(0,i).trim(),c=o.slice(i+2).trim();if(!c.length)continue;if(Object.hasOwn(n,r))n[r]+=`
${c}`;else n[r]=c}else{let r=o.trim();if(!r.length)continue;if(Object.hasOwn(n,""))n[""]+=`
${r}`;else n[""]=r}}return n}function Od(e){let s=[];for(let[n,o]of Object.entries(e))for(let i of o.split(`
`)){let r=i.trim();if(!r.length)continue;s.push(n?`${n}: ${r}`:r)}return s.join(`
`)}function re(e,s){return`${e}: ${s.split(`
`).join(`
${e}: `)}`}
export{Md,xi,nt,zs,Le,Od,re};

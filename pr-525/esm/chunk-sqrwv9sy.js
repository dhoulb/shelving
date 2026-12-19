import{u}from"./chunk-g1z6w585.js";import{r}from"./chunk-cfmx4tq6.js";function Ad(e){console.error(e)}function Ii(e){return typeof Error.isError==="function"?Error.isError(e):e instanceof Error}function Ze(e){return typeof e==="string"?e:u(e)&&typeof e.message==="string"?e.message:void 0}function $s(e,s=$s){let n=Ze(e);if(n===void 0)throw new r("Message is required",{received:e,caller:s});return n}function Ae(e){let s=$s(e,Ae).split(`
`),n={};for(let o of s){let i=o.indexOf(": ");if(i>=0){let t=o.slice(0,i).trim(),c=o.slice(i+2).trim();if(!c.length)continue;if(Object.hasOwn(n,t))n[t]+=`
${c}`;else n[t]=c}else{let t=o.trim();if(!t.length)continue;if(Object.hasOwn(n,""))n[""]+=`
${t}`;else n[""]=t}}return n}function wd(e){let s=[];for(let[n,o]of Object.entries(e))for(let i of o.split(`
`)){let t=i.trim();if(!t.length)continue;s.push(n?`${n}: ${t}`:t)}return s.join(`
`)}function te(e,s){return`${e}: ${s.split(`
`).join(`
${e}: `)}`}
export{Ad,Ii,Ze,$s,Ae,wd,te};

import{u}from"./chunk-33wtewbh.js";import{r}from"./chunk-cfmx4tq6.js";function Ad(e){console.error(e)}function Ii(e){return typeof Error.isError==="function"?Error.isError(e):e instanceof Error}function rt(e){return typeof e==="string"?e:u(e)&&typeof e.message==="string"?e.message:void 0}function Fs(e,s=Fs){let n=rt(e);if(n===void 0)throw new r("Message is required",{received:e,caller:s});return n}function we(e){let s=Fs(e,we).split(`
`),n={};for(let o of s){let i=o.indexOf(": ");if(i>=0){let t=o.slice(0,i).trim(),c=o.slice(i+2).trim();if(!c.length)continue;if(Object.hasOwn(n,t))n[t]+=`
${c}`;else n[t]=c}else{let t=o.trim();if(!t.length)continue;if(Object.hasOwn(n,""))n[""]+=`
${t}`;else n[""]=t}}return n}function wd(e){let s=[];for(let[n,o]of Object.entries(e))for(let i of o.split(`
`)){let t=i.trim();if(!t.length)continue;s.push(n?`${n}: ${t}`:t)}return s.join(`
`)}function te(e,s){return`${e}: ${s.split(`
`).join(`
${e}: `)}`}
export{Ad,Ii,rt,Fs,we,wd,te};

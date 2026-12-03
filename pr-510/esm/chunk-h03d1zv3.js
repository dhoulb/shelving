import{l}from"./chunk-99jx9aa0.js";import{r}from"./chunk-90kryzxh.js";function yc(e){console.error(e)}function ua(e){return typeof Error.isError==="function"?Error.isError(e):e instanceof Error}function Re(e){return typeof e==="string"?e:l(e)&&typeof e.message==="string"?e.message:void 0}function Ui(e,s=Ui){let n=Re(e);if(n===void 0)throw new r("Message is required",{received:e,caller:s});return n}function Ce(e){let s=Ui(e,Ce).split(`
`),n={};for(let o of s){let i=o.indexOf(": ");if(i>=0){let t=o.slice(0,i).trim(),c=o.slice(i+2).trim();if(!c.length)continue;if(Object.hasOwn(n,t))n[t]+=`
${c}`;else n[t]=c}else{let t=o.trim();if(!t.length)continue;if(Object.hasOwn(n,""))n[""]+=`
${t}`;else n[""]=t}}return n}function gc(e){let s=[];for(let[n,o]of Object.entries(e))for(let i of o.split(`
`)){let t=i.trim();if(!t.length)continue;s.push(n?`${n}: ${t}`:t)}return s.join(`
`)}function Z(e,s){return`${e}: ${s.split(`
`).join(`
${e}: `)}`}
export{yc,ua,Re,Ui,Ce,gc,Z};

function*ms(e,r,...n){for(let t of e)if(r(t,...n))yield t}function Kp(e,r,...n){if(!e.length)return e;let t=Array.from(ms(e,r,...n));return t.length===e.length?e:t}async function*zp(e,r,...n){for await(let t of e)if(r(t,...n))yield t}
export{ms,Kp,zp};

function*Ma(e,r,...n){for(let t of e)if(r(t,...n))yield t}function gp(e,r,...n){if(!e.length)return e;let t=Array.from(Ma(e,r,...n));return t.length===e.length?e:t}async function*Tp(e,r,...n){for await(let t of e)if(r(t,...n))yield t}
export{Ma,gp,Tp};

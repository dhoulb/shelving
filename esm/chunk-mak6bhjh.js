function*hs(e,r,...n){for(let t of e)if(r(t,...n))yield t}function Xp(e,r,...n){if(!e.length)return e;let t=Array.from(hs(e,r,...n));return t.length===e.length?e:t}async function*Jp(e,r,...n){for await(let t of e)if(r(t,...n))yield t}
export{hs,Xp,Jp};

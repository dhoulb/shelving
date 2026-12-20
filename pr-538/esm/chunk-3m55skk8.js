function*Ma(e,r,...n){for(let t of e)if(r(t,...n))yield t}function pp(e,r,...n){if(!e.length)return e;let t=Array.from(Ma(e,r,...n));return t.length===e.length?e:t}async function*cp(e,r,...n){for await(let t of e)if(r(t,...n))yield t}
export{Ma,pp,cp};

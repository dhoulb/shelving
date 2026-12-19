function*Ca(e,r,...n){for(let t of e)if(r(t,...n))yield t}function op(e,r,...n){if(!e.length)return e;let t=Array.from(Ca(e,r,...n));return t.length===e.length?e:t}async function*ip(e,r,...n){for await(let t of e)if(r(t,...n))yield t}
export{Ca,op,ip};

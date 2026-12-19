function*Ra(e,r,...n){for(let t of e)if(r(t,...n))yield t}function sm(e,r,...n){if(!e.length)return e;let t=Array.from(Ra(e,r,...n));return t.length===e.length?e:t}async function*am(e,r,...n){for await(let t of e)if(r(t,...n))yield t}
export{Ra,sm,am};

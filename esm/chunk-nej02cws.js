function*Da(e,r,...n){for(let t of e)if(r(t,...n))yield t}function ap(e,r,...n){if(!e.length)return e;let t=Array.from(Da(e,r,...n));return t.length===e.length?e:t}async function*lp(e,r,...n){for await(let t of e)if(r(t,...n))yield t}
export{Da,ap,lp};

function*Ba(e,r,...n){for(let t of e)if(r(t,...n))yield t}function xp(e,r,...n){if(!e.length)return e;let t=Array.from(Ba(e,r,...n));return t.length===e.length?e:t}async function*bp(e,r,...n){for await(let t of e)if(r(t,...n))yield t}
export{Ba,xp,bp};

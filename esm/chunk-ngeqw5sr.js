function*$a(e,r,...n){for(let t of e)if(r(t,...n))yield t}function bp(e,r,...n){if(!e.length)return e;let t=Array.from($a(e,r,...n));return t.length===e.length?e:t}async function*Sp(e,r,...n){for await(let t of e)if(r(t,...n))yield t}
export{$a,bp,Sp};

function*Oa(e,r,...n){for(let t of e)if(r(t,...n))yield t}function pp(e,r,...n){if(!e.length)return e;let t=Array.from(Oa(e,r,...n));return t.length===e.length?e:t}async function*cp(e,r,...n){for await(let t of e)if(r(t,...n))yield t}
export{Oa,pp,cp};

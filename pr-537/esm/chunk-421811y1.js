function*qa(e,r,...n){for(let t of e)if(r(t,...n))yield t}function Tp(e,r,...n){if(!e.length)return e;let t=Array.from(qa(e,r,...n));return t.length===e.length?e:t}async function*xp(e,r,...n){for await(let t of e)if(r(t,...n))yield t}
export{qa,Tp,xp};

function*Sa(e,r,...n){for(let t of e)if(r(t,...n))yield t}function Zm(e,r,...n){if(!e.length)return e;let t=Array.from(Sa(e,r,...n));return t.length===e.length?e:t}async function*ep(e,r,...n){for await(let t of e)if(r(t,...n))yield t}
export{Sa,Zm,ep};

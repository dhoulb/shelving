function*Is(e,r,...n){for(let t of e)if(r(t,...n))yield t}function Wp(e,r,...n){if(!e.length)return e;let t=Array.from(Is(e,r,...n));return t.length===e.length?e:t}async function*Yp(e,r,...n){for await(let t of e)if(r(t,...n))yield t}
export{Is,Wp,Yp};

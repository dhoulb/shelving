function*Na(e,r,...n){for(let t of e)if(r(t,...n))yield t}function hp(e,r,...n){if(!e.length)return e;let t=Array.from(Na(e,r,...n));return t.length===e.length?e:t}async function*Ip(e,r,...n){for await(let t of e)if(r(t,...n))yield t}
export{Na,hp,Ip};

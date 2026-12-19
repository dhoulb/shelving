function*La(e,r,...n){for(let t of e)if(r(t,...n))yield t}function yp(e,r,...n){if(!e.length)return e;let t=Array.from(La(e,r,...n));return t.length===e.length?e:t}async function*hp(e,r,...n){for await(let t of e)if(r(t,...n))yield t}
export{La,yp,hp};

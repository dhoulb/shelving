function*Ss(e,r,...n){for(let t of e)if(r(t,...n))yield t}function im(e,r,...n){if(!e.length)return e;let t=Array.from(Ss(e,r,...n));return t.length===e.length?e:t}async function*sm(e,r,...n){for await(let t of e)if(r(t,...n))yield t}
export{Ss,im,sm};

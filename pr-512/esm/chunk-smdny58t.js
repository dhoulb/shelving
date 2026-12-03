function*fs(e,r,...n){for(let t of e)if(r(t,...n))yield t}function Yp(e,r,...n){if(!e.length)return e;let t=Array.from(fs(e,r,...n));return t.length===e.length?e:t}async function*Xp(e,r,...n){for await(let t of e)if(r(t,...n))yield t}
export{fs,Yp,Xp};

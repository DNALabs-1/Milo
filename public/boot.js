// Runs before the page draws: pick the right colours straight away so nothing flashes (kept as a file so
// the strict security policy allows it).
if(location.pathname.indexOf("/app")===0)document.documentElement.classList.add("booting");try{var L=JSON.parse(localStorage.getItem("milo-look")||"{}");if(L.look==="classic"){var d=document.documentElement;d.classList.add("classic");var m=L.mode==="auto"?(matchMedia("(prefers-color-scheme: dark)").matches?"night":"day"):(L.mode||"day");d.classList.add(m)}}catch(e){}

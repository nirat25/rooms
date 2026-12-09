/* Option switcher for comparing directions. Prototype-only; never ships.
   Adds a small square-cornered tab in the bottom-left corner that opens a list of the
   directions. It sits in the page margin and never covers content on wide screens; on
   phones it collapses to a 32px square. Hidden when the URL has ?clean=1. */
(function () {
  if (new URLSearchParams(location.search).has("clean")) return;
  const options = [
    { slug: "glass-office", name: "Glass office" },
    { slug: "office", name: "Brick office" },
    { slug: "mill", name: "Mill" },
    { slug: "gallery", name: "Gallery" },
    { slug: "atelier", name: "Atelier" },
    { slug: "proun", name: "Proun Room (round 3)" },
  ];
  const here = location.pathname.split("/").slice(-2, -1)[0];
  const css = `
  .rx-switch{position:fixed;left:12px;bottom:12px;z-index:2147483000;font:500 12px/1.2 ui-sans-serif,system-ui,sans-serif;color:#111}
  .rx-switch button{all:unset;cursor:pointer;display:block;background:#fff;border:1px solid #111;padding:6px 8px}
  .rx-switch button:focus-visible{outline:2px solid #111;outline-offset:2px}
  .rx-switch ul{display:none;list-style:none;margin:0 0 4px;padding:0;background:#fff;border:1px solid #111}
  .rx-switch.open ul{display:block}
  .rx-switch a{display:block;padding:6px 10px;color:#111;text-decoration:none}
  .rx-switch a[aria-current]{font-weight:700;text-decoration:underline}
  @media (max-width:600px){.rx-switch button span{display:none}.rx-switch button::before{content:"⇄"}}`;
  const style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);
  const box = document.createElement("nav");
  box.className = "rx-switch";
  box.setAttribute("aria-label", "Design options");
  box.innerHTML = `<ul>${options
    .map((o) => `<li><a href="../${o.slug}/index.html"${o.slug === here ? ' aria-current="page"' : ""}>${o.name}</a></li>`)
    .join("")}</ul><button type="button" aria-expanded="false"><span>Options</span></button>`;
  const btn = box.querySelector("button");
  btn.addEventListener("click", () => {
    const open = box.classList.toggle("open");
    btn.setAttribute("aria-expanded", String(open));
  });
  document.addEventListener("DOMContentLoaded", () => document.body.appendChild(box));
  if (document.readyState !== "loading") document.body.appendChild(box);
})();

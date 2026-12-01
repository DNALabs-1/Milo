/** On pages other than the home page, in-page links ("#how") point back to the home page ("/#how"). */
export function homeHref(href: string): string {
  const home = typeof location === "undefined" || location.pathname === "/" || location.pathname === "/index.html";
  return href.startsWith("#") && !home ? "/" + href : href;
}

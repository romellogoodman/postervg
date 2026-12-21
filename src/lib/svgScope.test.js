import { describe, expect, it } from "vitest";
import { scopeCss, scopeSvg } from "./svgScope.js";

const css = (s) => scopeCss(s, "p").replace(/\s+/g, " ").trim();

describe("scopeCss", () => {
  it("prefixes classes and ids, including compound and escaped names", () => {
    expect(css(".st0{fill:red}")).toBe(".p-st0{fill:red}");
    expect(css(".a.b > #c, .d:hover{x:y}")).toBe(
      ".p-a.p-b > #p-c, .p-d:hover{x:y}"
    );
    expect(css(".\\31 a{x:y}")).toBe(".p-\\31 a{x:y}");
  });
  it("pins nameless selectors under the layer root", () => {
    expect(css("rect, *{x:y}")).toBe(".p rect, .p *{x:y}");
    expect(css("svg path{x:y}")).toBe(".p path{x:y}");
    expect(css("svg{x:y}")).toBe(".p, .p svg{x:y}");
  });
  it("leaves hex colors and strings alone but rewrites url refs", () => {
    expect(css(".a{fill:#fff;stroke:url(#g);mask:url('#m')}")).toBe(
      ".p-a{fill:#fff;stroke:url(#p-g);mask:url('#p-m')}"
    );
    expect(css('.a{content:"}.b{"}.c{x:y}')).toBe(
      '.p-a{content:"}.b{"}.p-c{x:y}'
    );
  });
  it("walks into @media and keeps @import and @font-face", () => {
    expect(css("@media print{.a{x:y}}")).toBe("@media print{.p-a{x:y}}");
    expect(css("@import url('x;y');.a{x:y}")).toBe(
      "@import url('x;y');.p-a{x:y}"
    );
    expect(css("@font-face{font-family:F}")).toBe("@font-face{font-family:F}");
  });
  it("renames keyframes with their uses", () => {
    expect(css("@keyframes spin{0%{x:y}} .a{animation: 2s spin linear}")).toBe(
      "@keyframes p-spin{0%{x:y}} .p-a{animation: 2s p-spin linear}"
    );
  });
});

describe("scopeSvg", () => {
  it("rewrites ids, references and labels", () => {
    const { content } = scopeSvg(
      '<defs><linearGradient id="g"/></defs><g aria-labelledby="t u" fill="url(#g)" style="stroke:url(#g)"><title id="t">x</title><a xlink:href="#t"/><a href="https://x.com/#t"/></g>',
      {},
      "p"
    );
    expect(content).toContain('id="p-g"');
    expect(content).toContain('fill="url(#p-g)"');
    expect(content).toContain("stroke:url(#p-g)");
    expect(content).toContain('aria-labelledby="p-t p-u"');
    expect(content).toMatch(/<a [^>]*:href="#p-t"/);
    expect(content).toContain('href="https://x.com/#t"');
  });
  it("scopes root attributes and tags the root when there's a stylesheet", () => {
    const { attrs } = scopeSvg(
      "<style>path{fill:red}</style>",
      { id: "Layer_1", class: "a b", fill: "red" },
      "p"
    );
    expect(attrs).toEqual({ id: "p-Layer_1", class: "p p-a p-b", fill: "red" });
  });
  it("returns well-formed XML", () => {
    const { content } = scopeSvg(
      '<style>.a &gt; .b{x:y}</style><path d="M0 0"><title>a&nbsp;&amp; b</title></path>',
      {},
      "p"
    );
    const doc = new DOMParser().parseFromString(
      `<svg xmlns="http://www.w3.org/2000/svg">${content}</svg>`,
      "image/svg+xml"
    );
    expect(doc.querySelector("parsererror")).toBeNull();
    expect(doc.querySelector("style").textContent).toContain(".p-a > .p-b");
  });
});

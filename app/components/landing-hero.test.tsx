import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { LandingHero } from "./landing-hero";

function renderHero() {
  return renderToStaticMarkup(
    <MemoryRouter>
      <LandingHero />
    </MemoryRouter>
  );
}

function classesOf(html: string, tag: string) {
  const match = html.match(new RegExp(`<${tag} class="([^"]*)"`));
  if (!match) throw new Error(`No <${tag}> with a class in the hero`);
  return match[1].split(" ");
}

describe("LandingHero", () => {
  it("centers the hero text", () => {
    const section = classesOf(renderHero(), "section");
    expect(section).toContain("text-center");
    expect(section).not.toContain("text-left");
  });

  it("centers the subtitle block", () => {
    expect(classesOf(renderHero(), "p")).toContain("mx-auto");
  });

  it("centers the button row", () => {
    const row = classesOf(renderHero(), "div");
    expect(row).toContain("justify-center");
    expect(row).not.toContain("justify-start");
  });

  it("keeps the hero centered at every width", () => {
    const html = renderHero();
    const classes = ["section", "h1", "p", "div"].flatMap((tag) =>
      classesOf(html, tag)
    );
    const variantAlignment =
      /:(text-(left|center|right|start|end)|justify-|mx-|ml-|mr-)/;
    expect(classes.filter((c) => variantAlignment.test(c))).toEqual([]);
  });

  it("links Browse Courses to the catalogue", () => {
    const html = renderHero();
    expect(html).toContain('href="/courses"');
    expect(html).toContain("Browse Courses");
    expect(html).toContain("Learn to code,");
  });
});

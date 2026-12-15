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
  it("left-aligns the hero text", () => {
    const section = classesOf(renderHero(), "section");
    expect(section).toContain("text-left");
    expect(section).not.toContain("text-center");
  });

  it("does not center the subtitle", () => {
    expect(classesOf(renderHero(), "p")).not.toContain("mx-auto");
  });

  it("starts the button row at the left edge", () => {
    const row = classesOf(renderHero(), "div");
    expect(row).toContain("justify-start");
    expect(row).not.toContain("justify-center");
  });

  it("links Browse Courses to the catalogue", () => {
    const html = renderHero();
    expect(html).toContain('href="/courses"');
    expect(html).toContain("Browse Courses");
    expect(html).toContain("Learn to code,");
  });
});

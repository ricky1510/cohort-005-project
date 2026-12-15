import { describe, it, expect } from "vitest";
import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import Home from "./home";
import type { Route } from "./+types/home";
import { getCountryTierInfo, COUNTRIES } from "~/lib/ppp";

const loaderData = {
  featuredCourses: [],
  totalCourses: 0,
  totalCategories: 0,
  users: [],
  currentUser: null,
  devCountry: null,
  countryTierInfo: getCountryTierInfo(null),
  countries: COUNTRIES,
} satisfies Route.ComponentProps["loaderData"];

function renderHome() {
  const Stub = createRoutesStub([
    {
      id: "home",
      path: "/",
      Component: Home,
      loader: () => loaderData,
    },
  ]);
  return renderToString(
    <Stub
      initialEntries={["/"]}
      hydrationData={{ loaderData: { home: loaderData } }}
    />
  );
}

describe("home page", () => {
  it("says learners study on their own schedule", () => {
    expect(renderHome()).toContain("Learn on your own schedule");
  });
});

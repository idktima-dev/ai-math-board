import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReviewFormula } from "./SolutionReview";

describe("solution review formulas", () => {
  it("renders invalid LaTeX as readable source instead of throwing", () => {
    const markup = renderToStaticMarkup(
      createElement(ReviewFormula, { latex: "\\notARealCommand{" }),
    );

    expect(markup).toContain("\\notARealCommand{");
    expect(markup).toContain("formula-fallback");
  });
});

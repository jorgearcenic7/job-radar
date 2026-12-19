import { describe, it } from "node:test";
import { assertEqual } from "../../testing/support.ts";
import { analyzeMatch } from "./analyze-match.ts";
import { compareAnalyses } from "./compare.ts";
import { missingInputs } from "./input.ts";

// All CVs and job offers in this file are fictional.

const offer = "Requisitos\n- Docker.\n- React.";
const cvBefore =
  "EXPERIENCIA\n- Desarrollé una tienda online con React para un comercio local.\n\nHABILIDADES\nDocker";
const cvAfter =
  "EXPERIENCIA\n- Desarrollé una tienda online con React para un comercio local.\n- Desplegué la tienda en contenedores Docker en un servidor propio.\n\nHABILIDADES\nDocker";

describe("comparison between analyses", () => {
  it("reports no changes when nothing changed", () => {
    const result = analyzeMatch(cvBefore, offer);
    assertEqual(compareAnalyses(result, analyzeMatch(cvBefore, offer)), {
      coverage: {
        before: result.coverage.percentage,
        after: result.coverage.percentage,
      },
      changes: [],
    });
  });

  it("lists the requirements whose status changed and the coverage before and after", () => {
    const before = analyzeMatch(cvBefore, offer);
    const after = analyzeMatch(cvAfter, offer);
    assertEqual(compareAnalyses(before, after), {
      coverage: { before: 75, after: 100 },
      changes: [
        {
          requirementId: "concept:docker",
          label: "Docker",
          before: "mentioned",
          after: "supported",
        },
      ],
    });
  });

  it("reports requirements added to or removed from the offer", () => {
    const before = analyzeMatch(cvBefore, offer);
    const after = analyzeMatch(cvBefore, "Requisitos\n- React.\n- Python.");
    assertEqual(compareAnalyses(before, after).changes, [
      {
        requirementId: "concept:python",
        label: "Python",
        before: null,
        after: "missing",
      },
      {
        requirementId: "concept:docker",
        label: "Docker",
        before: "mentioned",
        after: null,
      },
    ]);
  });
});

describe("analysis input", () => {
  it("reports blank texts", () => {
    assertEqual(missingInputs("   \n", "Requisitos"), ["cv"]);
    assertEqual(missingInputs("", ""), ["cv", "offer"]);
    assertEqual(missingInputs("CV", "Oferta"), []);
  });
});

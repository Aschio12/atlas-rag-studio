import { describe, expect, it } from "vitest";
import { followUps, starterQuestions } from "./suggestions";

describe("starterQuestions", () => {
  it("has nothing to suggest for an empty workspace, or one with only empty projects", () => {
    expect(starterQuestions([])).toEqual([]);
    expect(starterQuestions([{ name: "Handbook", document_count: 0 }])).toEqual([]);
  });

  it("uses the project's name when there is one", () => {
    const questions = starterQuestions([{ name: "Handbook", document_count: 3 }]);
    expect(questions).toHaveLength(4);
    expect(questions[0]).toBe("What is in Handbook?");
    expect(questions.every((q) => q.includes("Handbook"))).toBe(true);
  });

  it("offers a comparison when there are several, and ignores empty ones", () => {
    const questions = starterQuestions([{ name: "Handbook", document_count: 2 }, { name: "Empty", document_count: 0 }, { name: "Legal", document_count: 5 }]);
    expect(questions).toContain("Compare Handbook and Legal.");
    expect(questions.join(" ")).not.toContain("Empty");
    expect(questions.length).toBeLessThanOrEqual(4);
  });

  it("treats a missing count as having documents", () => {
    expect(starterQuestions([{ name: "A" }])).toHaveLength(4);
  });
});

describe("followUps", () => {
  it("keeps at most three, drops blanks, repeats and what was already asked", () => {
    expect(followUps(["  What about shipping? ", "", "what is the refund window?", "What about shipping?", "A", "B", "C"], ["What is the refund window?"])).toEqual(["What about shipping?", "A", "B"]);
  });

  it("drops absurdly long ones", () => {
    expect(followUps(["x".repeat(500), "ok"], [])).toEqual(["ok"]);
  });
});

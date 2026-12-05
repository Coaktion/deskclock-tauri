import { describe, it, expect } from "vitest";
import { MAX_SUMMARY_DAYS } from "@domain/usecases/llm/SummarizeWorkdays";
import { summaryScopeNote } from "@presentation/hooks/daySummaries";

describe("summaryScopeNote", () => {
  it("cala quando a busca cabe no teto", () => {
    expect(summaryScopeNote(1)).toBeNull();
    expect(summaryScopeNote(MAX_SUMMARY_DAYS)).toBeNull();
  });

  it("avisa o corte quando a busca passa do teto", () => {
    expect(summaryScopeNote(MAX_SUMMARY_DAYS + 1)).toBe(
      `A busca trouxe ${MAX_SUMMARY_DAYS + 1} dias; o resumo cobre os ${MAX_SUMMARY_DAYS} mais recentes.`
    );
  });

  it("não avisa nada numa busca sem dia", () => {
    expect(summaryScopeNote(0)).toBeNull();
  });
});

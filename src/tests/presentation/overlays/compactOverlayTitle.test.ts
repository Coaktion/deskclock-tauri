import { describe, expect, it } from "vitest";

import { compactOverlayTitle } from "@presentation/overlays/compactOverlayTitle";

describe("compactOverlayTitle", () => {
  it("mostra o nome da tarefa ativa", () => {
    expect(compactOverlayTitle({ name: "Revisar PR" }, null)).toBe("Revisar PR");
  });

  it("apara espaços do nome", () => {
    expect(compactOverlayTitle({ name: "  Revisar PR  " }, null)).toBe("Revisar PR");
  });

  it("usa 'Tarefa sem nome' quando o nome é nulo ou vazio", () => {
    expect(compactOverlayTitle({ name: null }, null)).toBe("Tarefa sem nome");
    expect(compactOverlayTitle({ name: "   " }, null)).toBe("Tarefa sem nome");
  });

  it("sem tarefa, convida a ver as planejadas", () => {
    expect(compactOverlayTitle(null, null)).toBe("Ver tarefas planejadas");
  });

  it("acrescenta o workspace quando informado", () => {
    expect(compactOverlayTitle({ name: "Revisar PR" }, "Pessoal")).toBe("Revisar PR — Pessoal");
    expect(compactOverlayTitle(null, "Pessoal")).toBe("Ver tarefas planejadas — Pessoal");
  });
});

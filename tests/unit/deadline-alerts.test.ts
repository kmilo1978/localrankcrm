import { describe, expect, it } from "vitest";
import { getDeadlineAlerts, levelFor } from "@/lib/deadline-alerts";
import type { DevelopmentItem } from "@/lib/developments-store";

const NOW = new Date(2026, 11, 20, 15, 0, 0); // 20-dic-2026, a media tarde

function dev(over: Partial<DevelopmentItem> = {}): DevelopmentItem {
  return {
    id: "d1",
    name: "App",
    description: "",
    category: "",
    tags: [],
    webUrl: "",
    githubUrl: "",
    tools: [],
    scale: "focus",
    kind: "both",
    showOnDashboard: true,
    whereILeftOff: "",
    actions: [],
    reminders: [],
    potentialScore: 3,
    internalScore: 3,
    easeScore: 3,
    lastTouchedAt: "",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "",
    ...over,
  };
}

describe("deadline-alerts", () => {
  it("niveles según los días que faltan", () => {
    expect(levelFor(-2)).toBe("overdue");
    expect(levelFor(0)).toBe("today");
    expect(levelFor(1)).toBe("soon");
    expect(levelFor(3)).toBe("soon");
    expect(levelFor(4)).toBe("upcoming");
    expect(levelFor(7)).toBe("upcoming");
    expect(levelFor(8)).toBeNull();
  });

  it("no avisa si el plazo está lejos o no hay fecha", () => {
    expect(getDeadlineAlerts([dev({ deadline: "2027-01-19" }), dev({ id: "d2" })], NOW)).toEqual([]);
  });

  it("avisa del plazo del desarrollo con mensaje claro", () => {
    const [a] = getDeadlineAlerts([dev({ deadline: "2026-12-21" })], NOW);
    expect(a).toMatchObject({ level: "soon", daysLeft: 1, kind: "project", message: "«App» vence mañana" });
    expect(getDeadlineAlerts([dev({ deadline: "2026-12-20" })], NOW)[0]!.message).toBe("«App» vence HOY");
    expect(getDeadlineAlerts([dev({ deadline: "2026-12-17" })], NOW)[0]).toMatchObject({
      level: "overdue",
      message: "«App» está atrasado 3 días",
    });
  });

  it("incluye pasos pendientes con fecha, ignora los hechos", () => {
    const alerts = getDeadlineAlerts(
      [
        dev({
          actions: [
            { id: "a1", title: "Conectar pagos", done: false, dueDate: "2026-12-23" },
            { id: "a2", title: "Ya hecho", done: true, dueDate: "2026-12-21" },
          ],
        }),
      ],
      NOW
    );
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ kind: "step", message: "Paso «Conectar pagos» de «App» vence en 3 días" });
  });

  it("ignora desarrollos terminados", () => {
    expect(getDeadlineAlerts([dev({ scale: "done", deadline: "2026-12-21" })], NOW)).toEqual([]);
  });

  it("ordena del más urgente al menos urgente", () => {
    const alerts = getDeadlineAlerts(
      [
        dev({ id: "a", name: "Lejano", deadline: "2026-12-26" }),
        dev({ id: "b", name: "Vencido", deadline: "2026-12-18" }),
        dev({ id: "c", name: "Mañana", deadline: "2026-12-21" }),
      ],
      NOW
    );
    expect(alerts.map((a) => a.devName)).toEqual(["Vencido", "Mañana", "Lejano"]);
  });

  it("la firma cambia al cruzar de etapa (vuelve a avisar) y es estable dentro de la misma", () => {
    const sig = (daysAhead: number) =>
      getDeadlineAlerts([dev({ deadline: "2026-12-30" })], new Date(2026, 11, 30 - daysAhead, 9, 0))[0]!.signature;
    expect(sig(7)).not.toBe(sig(3));
    expect(sig(3)).not.toBe(sig(1));
    expect(sig(1)).not.toBe(sig(0));
    expect(sig(3)).toBe(getDeadlineAlerts([dev({ deadline: "2026-12-30" })], new Date(2026, 11, 28, 22, 0))[0]!.signature); // 2 días: misma etapa "d3"
  });

  it("vencido: avisa una vez por día", () => {
    const d = dev({ deadline: "2026-12-10" });
    const day1 = getDeadlineAlerts([d], new Date(2026, 11, 20, 9))[0]!.signature;
    const sameDay = getDeadlineAlerts([d], new Date(2026, 11, 20, 18))[0]!.signature;
    const nextDay = getDeadlineAlerts([d], new Date(2026, 11, 21, 9))[0]!.signature;
    expect(sameDay).toBe(day1);
    expect(nextDay).not.toBe(day1);
  });
});

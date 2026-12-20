import { describe, expect, it } from "vitest";
import {
  type Reminder,
  describeOverdue,
  dismissReminder,
  getPopupReminders,
  nextOccurrence,
  parseLocalDateTime,
  rescheduleToTomorrow,
  snoozeReminder,
  toLocalDateTime,
} from "@/lib/reminders";

const base: Reminder = {
  id: "r1",
  title: "Llamar",
  description: "",
  dateTime: "2026-12-20T10:00",
  repeat: "none",
  sound: true,
  active: true,
  dismissed: false,
  createdAt: "2026-12-01",
};
const NOW = new Date(2026, 11, 20, 10, 30, 0); // 20-dic-2026 10:30 hora local

describe("reminders", () => {
  it("toLocalDateTime usa hora local y hace ida y vuelta", () => {
    expect(toLocalDateTime(NOW)).toBe("2026-12-20T10:30");
    expect(parseLocalDateTime("2026-12-20T10:30").getTime()).toBe(NOW.getTime());
  });

  it("posponer 5 min suma exactamente 5 minutos locales (sin desfase de zona horaria)", () => {
    const [r] = snoozeReminder([base], "r1", 5, NOW);
    expect(r!.dateTime).toBe("2026-12-20T10:35");
  });

  it("reprogramar lleva a mañana 9:00", () => {
    const [r] = rescheduleToTomorrow([base], "r1", NOW);
    expect(r!.dateTime).toBe("2026-12-21T09:00");
  });

  it("'Entendido' archiva uno único y avanza uno repetitivo", () => {
    expect(dismissReminder([base], "r1", NOW)[0]).toMatchObject({ dismissed: true, active: false });
    const daily = { ...base, repeat: "daily" as const };
    expect(dismissReminder([daily], "r1", NOW)[0]).toMatchObject({ dateTime: "2026-12-21T10:00", active: true });
  });

  it("un recordatorio repetitivo atrasado salta a la próxima ocurrencia FUTURA", () => {
    expect(nextOccurrence("2026-12-10T08:00", "daily", NOW)).toBe("2026-12-21T08:00");
    expect(nextOccurrence("2026-11-20T08:00", "monthly", NOW)).toBe("2027-01-20T08:00");
    expect(nextOccurrence("2026-12-01T08:00", "weekly", NOW)).toBe("2026-12-22T08:00");
  });

  it("solo muestra popup de los vencidos, activos y con popup habilitado", () => {
    const list: Reminder[] = [
      base,
      { ...base, id: "futuro", dateTime: "2026-12-20T11:00" },
      { ...base, id: "off", popup: false },
      { ...base, id: "inactivo", active: false },
      { ...base, id: "hecho", dismissed: true },
    ];
    expect(getPopupReminders(list, NOW).map((r) => r.id)).toEqual(["r1"]);
  });

  it("describe cuánto lleva vencido", () => {
    expect(describeOverdue("2026-12-20T10:30", NOW)).toBe("Ahora");
    expect(describeOverdue("2026-12-20T10:15", NOW)).toBe("Hace 15 min");
    expect(describeOverdue("2026-12-20T07:30", NOW)).toBe("Hace 3 h");
    expect(describeOverdue("2026-12-18T10:30", NOW)).toBe("Hace 2 días");
  });
});

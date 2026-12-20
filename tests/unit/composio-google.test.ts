import { describe, expect, it } from "vitest";
import { parseCalendarEvents, parseGmailMessages, parseSender } from "@/lib/composio-google";
import { buildMeetingReminders, mergeGmailIntoConversations } from "@/lib/composio-client";
import type { Reminder } from "@/lib/reminders";

describe("composio-google parsers", () => {
  it("separa nombre y correo del remitente", () => {
    expect(parseSender('"vercel[bot]" <notifications@github.com>')).toEqual({ name: "vercel[bot]", email: "notifications@github.com" });
    expect(parseSender("a@b.com")).toEqual({ name: "a@b.com", email: "a@b.com" });
    expect(parseSender("Google <no-reply@accounts.google.com>").name).toBe("Google");
  });

  it("parsea mensajes de Gmail", () => {
    const msgs = parseGmailMessages({
      messages: [
        { messageId: "m1", threadId: "t1", sender: "Ana <ana@x.com>", to: "yo@x.com", subject: "Hola", messageText: "Texto", messageTimestamp: "2026-12-20T16:20:08Z", labelIds: ["UNREAD", "INBOX"] },
        { threadId: "sin-id" },
      ],
    });
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatchObject({ id: "m1", threadId: "t1", fromName: "Ana", fromEmail: "ana@x.com", unread: true, subject: "Hola" });
  });

  it("parsea eventos: quita duplicados y cancelados, detecta todo el día y Meet", () => {
    const ev = (id: string, extra: object = {}) => ({
      source_calendar_summary: "Principal",
      event: { id, summary: `E-${id}`, start: { dateTime: "2026-12-21T15:00:00-05:00" }, end: { dateTime: "2026-12-21T16:00:00-05:00" }, ...extra },
    });
    const out = parseCalendarEvents({
      events: [
        ev("a", { hangoutLink: "https://meet.google.com/abc" }),
        ev("a"),
        ev("b", { status: "cancelled" }),
        { event: { id: "c", summary: "Festivo", start: { date: "2026-12-25" }, end: { date: "2026-12-26" } } },
      ],
    });
    expect(out.map((e) => e.id)).toEqual(["a", "c"]);
    expect(out[0]!.meetLink).toBe("https://meet.google.com/abc");
    expect(out.find((e) => e.id === "c")!.allDay).toBe(true);
  });
});

describe("mergeGmailIntoConversations", () => {
  const base = { id: "m1", threadId: "t1", fromName: "Ana", fromEmail: "ana@x.com", to: "", subject: "Hola", text: "Cuerpo", date: "2026-12-20T10:00:00.000Z", unread: true, labels: ["INBOX", "UNREAD"] };

  it("crea la conversación en el canal email y no duplica en una segunda sincronización", () => {
    const first = mergeGmailIntoConversations([], [base]);
    expect(first.added).toBe(1);
    expect(first.conversations[0]).toMatchObject({ id: "gmail_t1", channel: "email", contactName: "Ana", phone: "ana@x.com", unread: 1 });
    const again = mergeGmailIntoConversations(first.conversations, [base]);
    expect(again.added).toBe(0);
    expect(again.conversations).toHaveLength(1);
  });

  it("agrega solo los mensajes nuevos del hilo y conserva lo gestionado localmente", () => {
    const first = mergeGmailIntoConversations([], [base]).conversations.map((c) => ({ ...c, tags: ["vip"], status: "pending" as const }));
    const next = mergeGmailIntoConversations(first, [base, { ...base, id: "m2", subject: "Re: Hola", date: "2026-12-20T11:00:00.000Z" }]);
    expect(next.added).toBe(1);
    const c = next.conversations[0]!;
    expect(c.messages).toHaveLength(2);
    expect(c.tags).toEqual(["vip"]);
    expect(c.status).toBe("pending");
    expect(c.lastMessage).toBe("Re: Hola");
    expect(c.unread).toBe(2);
  });
});

describe("buildMeetingReminders", () => {
  const now = new Date("2026-12-20T12:00:00");
  const ev = { id: "e1", title: "Demo cliente", start: "2026-12-20T15:00:00", end: "2026-12-20T16:00:00", allDay: false, meetLink: "https://meet.google.com/x", location: "", htmlLink: "", attendees: ["Ana"], calendar: "", description: "" };

  it("crea aviso con popup y sonido X minutos antes, y omite eventos de todo el día", () => {
    const { reminders, changed } = buildMeetingReminders([ev, { ...ev, id: "e2", allDay: true }], [], 10, now);
    expect(changed).toBe(true);
    expect(reminders).toHaveLength(1);
    expect(reminders[0]).toMatchObject({ id: "gcal_e1", popup: true, sound: true, dateTime: "2026-12-20T14:50" });
    expect(reminders[0]!.description).toContain("meet.google.com");
  });

  it("es idempotente, respeta el 'Entendido' y vuelve a avisar si cambia la hora", () => {
    const first = buildMeetingReminders([ev], [], 10, now).reminders;
    expect(buildMeetingReminders([ev], first, 10, now).changed).toBe(false);
    const dismissed: Reminder[] = first.map((r) => ({ ...r, dismissed: true }));
    expect(buildMeetingReminders([ev], dismissed, 10, now).changed).toBe(false);
    const moved = buildMeetingReminders([{ ...ev, start: "2026-12-20T17:00:00" }], dismissed, 10, now);
    expect(moved.changed).toBe(true);
    expect(moved.reminders[0]).toMatchObject({ dateTime: "2026-12-20T16:50", dismissed: false });
  });

  it("quita avisos pendientes de reuniones canceladas y no toca recordatorios propios", () => {
    const own: Reminder = { id: "mine", title: "x", description: "", dateTime: "2026-12-21T09:00", repeat: "none", sound: true, active: true, dismissed: false, createdAt: "" };
    const first = buildMeetingReminders([ev], [own], 10, now).reminders;
    const after = buildMeetingReminders([], first, 10, now);
    expect(after.reminders.map((r) => r.id)).toEqual(["mine"]);
  });

  it("no avisa de reuniones que empezaron hace más de 30 minutos", () => {
    const old = { ...ev, start: "2026-12-20T11:00:00" };
    expect(buildMeetingReminders([old], [], 10, now).reminders).toHaveLength(0);
  });
});

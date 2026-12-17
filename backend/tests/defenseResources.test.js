// =====================================================
// backend/tests/defenseResources.test.js
// Rooms, time slots, jury eligibility: access control, validation, the
// protection rules of the scheduling (no overlap, used resources), audit.
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { Room, TimeSlot, Teacher, Defense, AuditLog } from "../src/models/index.js";
import { resetDatabase, createFixtures, loginAs, withSession, ORIGIN } from "./helpers.js";

let fx;
let admin;

beforeAll(async () => { await connectDatabase(); });
afterAll(async () => { await disconnectDatabase(); });
beforeEach(async () => {
  await resetDatabase();
  fx = await createFixtures();
  admin = withSession(await loginAs(fx.admin.email));
});

// A defense that uses the given room and/or time slot (the other references are made up)
async function makeDefense({ room, slot } = {}) {
  const id = () => new mongoose.Types.ObjectId();
  return Defense.create({
    assignment: id(), student: id(), subject: id(), supervisor: id(),
    date: new Date("2027-06-15"), timeSlot: slot?._id ?? id(), room: room?._id ?? id(),
    createdBy: fx.admin._id,
    jury: [
      { teacher: id(), role: "president" },
      { teacher: id(), role: "member" },
      { teacher: id(), role: "member" },
    ],
  });
}

const makeSlot = (startTime, endTime, label = "Créneau") => TimeSlot.create({ label, startTime, endTime });

describe("Access control", () => {
  it("refuses visitors, teachers and students on every route", async () => {
    const room = await Room.create({ name: "Salle A1" });
    const urls = [
      ["get", "/api/admin/rooms"], ["post", "/api/admin/rooms"],
      ["patch", `/api/admin/rooms/${room._id}`], ["delete", `/api/admin/rooms/${room._id}`],
      ["get", "/api/admin/time-slots"], ["post", "/api/admin/time-slots"],
      ["get", "/api/admin/jury-teachers"], ["get", "/api/admin/defense-resources"],
    ];
    for (const [method, url] of urls) {
      expect((await request(app)[method](url).set("Origin", ORIGIN)).status).toBe(401);
    }

    const teacher = withSession(await loginAs(fx.teacherUser.email));
    const student = withSession(await loginAs(fx.studentUser.email));
    for (const session of [teacher, student]) {
      expect((await session.get("/api/admin/rooms")).status).toBe(403);
      expect((await session.post("/api/admin/rooms", { name: "Salle B1" })).status).toBe(403);
      expect((await session.delete(`/api/admin/rooms/${room._id}`)).status).toBe(403);
      expect((await session.get("/api/admin/time-slots")).status).toBe(403);
      expect((await session.get("/api/admin/jury-teachers")).status).toBe(403);
      expect((await session.get("/api/admin/defense-resources")).status).toBe(403);
    }
    expect(await Room.countDocuments({})).toBe(1);
  });
});

describe("Rooms", () => {
  it("creates a room and lists rooms in alphabetical order", async () => {
    const created = await admin.post("/api/admin/rooms", { name: "Salle B2", building: "Bloc B", capacity: 40 });
    expect(created.status).toBe(201);
    expect(created.body.room).toEqual({
      id: expect.any(String), name: "Salle B2", building: "Bloc B", capacity: 40, isActive: true, inUse: false,
    });
    await admin.post("/api/admin/rooms", { name: "Amphi 1" });

    const list = await admin.get("/api/admin/rooms");
    expect(list.body.items.map((room) => room.name)).toEqual(["Amphi 1", "Salle B2"]);
    expect(Object.keys(list.body.items[0]).sort()).toEqual(["building", "capacity", "id", "inUse", "isActive", "name"]);
  });

  it("refuses a name that already exists, whatever the capitals and accents", async () => {
    await admin.post("/api/admin/rooms", { name: "Salle Étoile" });
    for (const name of ["Salle Étoile", "salle etoile", "SALLE ÉTOILE"]) {
      expect((await admin.post("/api/admin/rooms", { name })).status).toBe(409);
    }
    expect(await Room.countDocuments({})).toBe(1);
  });

  it("refuses invalid data and unknown fields", async () => {
    const bad = [
      {}, { name: "A" }, { name: "x".repeat(81) }, { name: "Salle valide", capacity: 0 },
      { name: "Salle valide", capacity: 1001 }, { name: "Salle valide", capacity: 2.5 },
      { name: "Salle valide", capacity: "40" }, { name: "Salle valide", building: "x".repeat(81) },
      { name: "Salle valide", isActive: false }, { name: "Salle valide", inUse: true },
      { name: { $ne: null } },
    ];
    for (const body of bad) expect((await admin.post("/api/admin/rooms", body)).status).toBe(400);
    expect(await Room.countDocuments({})).toBe(0);
  });

  it("updates a room, including deactivating it and removing its capacity", async () => {
    const { room } = (await admin.post("/api/admin/rooms", { name: "Salle C1", capacity: 30 })).body;
    const url = `/api/admin/rooms/${room.id}`;

    expect((await admin.patch(url, { name: "Salle C1 bis", building: "Bloc C" })).body.room)
      .toMatchObject({ name: "Salle C1 bis", building: "Bloc C", capacity: 30 });
    expect((await admin.patch(url, { isActive: false })).body.room.isActive).toBe(false);
    expect((await admin.patch(url, { capacity: null })).body.room.capacity).toBeNull();
  });

  it("refuses to rename onto another room's name, empty updates and bad identifiers", async () => {
    await admin.post("/api/admin/rooms", { name: "Salle D1" });
    const { room } = (await admin.post("/api/admin/rooms", { name: "Salle D2" })).body;
    const url = `/api/admin/rooms/${room.id}`;

    expect((await admin.patch(url, { name: "salle d1" })).status).toBe(409);
    expect((await admin.patch(url, { name: "Salle D2" })).status).toBe(200); // keeping its own name
    expect((await admin.patch(url, {})).status).toBe(400);
    expect((await admin.patch(url, { inUse: false })).status).toBe(400);
    expect((await admin.patch("/api/admin/rooms/not-an-id", { name: "Salle X1" })).status).toBe(400);
    expect((await admin.patch("/api/admin/rooms/aaaaaaaaaaaaaaaaaaaaaaaa", { name: "Salle X1" })).status).toBe(404);
  });

  it("deletes an unused room but never a room used by a defense", async () => {
    const free = await Room.create({ name: "Salle libre" });
    const used = await Room.create({ name: "Salle utilisée" });
    await makeDefense({ room: used });

    expect((await admin.delete(`/api/admin/rooms/${free._id}`)).status).toBe(200);
    expect(await Room.findById(free._id)).toBeNull();

    const refused = await admin.delete(`/api/admin/rooms/${used._id}`);
    expect(refused.status).toBe(409);
    expect(await Room.findById(used._id)).not.toBeNull();

    const list = (await admin.get("/api/admin/rooms")).body.items;
    expect(list.find((room) => room.name === "Salle utilisée").inUse).toBe(true);

    // It can be deactivated instead
    expect((await admin.patch(`/api/admin/rooms/${used._id}`, { isActive: false })).status).toBe(200);
    expect((await admin.delete("/api/admin/rooms/aaaaaaaaaaaaaaaaaaaaaaaa")).status).toBe(404);
  });
});

describe("Time slots", () => {
  it("creates slots and lists them by start time", async () => {
    await admin.post("/api/admin/time-slots", { label: "Après-midi", startTime: "13:30", endTime: "14:30" });
    const morning = await admin.post("/api/admin/time-slots", { label: "Matin", startTime: "08:30", endTime: "09:30" });
    expect(morning.status).toBe(201);
    expect(morning.body.timeSlot).toMatchObject({ label: "Matin", startTime: "08:30", isActive: true, inUse: false });

    const list = await admin.get("/api/admin/time-slots");
    expect(list.body.items.map((slot) => slot.startTime)).toEqual(["08:30", "13:30"]);
    expect(Object.keys(list.body.items[0]).sort()).toEqual(["endTime", "id", "inUse", "isActive", "label", "startTime"]);
  });

  it("refuses invalid hours, a wrong order and unknown fields", async () => {
    const bad = [
      { label: "X", startTime: "25:00", endTime: "26:00" },
      { label: "X", startTime: "8:30", endTime: "9:30" },
      { label: "X", startTime: "08:60", endTime: "09:30" },
      { label: "X", startTime: "09:30", endTime: "08:30" },
      { label: "X", startTime: "09:30", endTime: "09:30" },
      { label: "", startTime: "08:30", endTime: "09:30" },
      { label: "x".repeat(41), startTime: "08:30", endTime: "09:30" },
      { label: "X", startTime: "08:30" },
      { label: "X", startTime: "08:30", endTime: "09:30", inUse: true },
    ];
    for (const body of bad) expect((await admin.post("/api/admin/time-slots", body)).status).toBe(400);
    expect(await TimeSlot.countDocuments({})).toBe(0);
  });

  it("refuses overlapping slots but accepts slots that only touch", async () => {
    await makeSlot("08:30", "09:30");
    const attempts = [
      ["09:00", "10:00"], // starts inside
      ["08:00", "09:00"], // ends inside
      ["08:45", "09:15"], // contained
      ["08:00", "10:00"], // contains
      ["08:30", "09:30"], // identical
    ];
    for (const [startTime, endTime] of attempts) {
      const res = await admin.post("/api/admin/time-slots", { label: "Chevauche", startTime, endTime });
      expect(res.status).toBe(409);
    }
    // Touching is fine
    expect((await admin.post("/api/admin/time-slots", { label: "Suite", startTime: "09:30", endTime: "10:30" })).status).toBe(201);
    expect((await admin.post("/api/admin/time-slots", { label: "Avant", startTime: "07:30", endTime: "08:30" })).status).toBe(201);
    expect(await TimeSlot.countDocuments({})).toBe(3);
  });

  it("counts inactive slots too when checking overlaps", async () => {
    const slot = await makeSlot("08:30", "09:30");
    await TimeSlot.updateOne({ _id: slot._id }, { $set: { isActive: false } });
    expect((await admin.post("/api/admin/time-slots", { label: "X", startTime: "09:00", endTime: "10:00" })).status).toBe(409);
  });

  it("updates the label and the state, and the hours of an unused slot", async () => {
    const slot = await makeSlot("08:30", "09:30");
    const other = await makeSlot("10:30", "11:30");
    const url = `/api/admin/time-slots/${slot._id}`;

    expect((await admin.patch(url, { label: "Premier créneau", isActive: false })).body.timeSlot)
      .toMatchObject({ label: "Premier créneau", isActive: false });
    // New hours (the slot may overlap ITSELF)
    expect((await admin.patch(url, { startTime: "08:00", endTime: "09:45" })).status).toBe(200);
    // ... but not another slot
    expect((await admin.patch(url, { endTime: "10:45" })).status).toBe(409);
    expect((await admin.patch(url, { startTime: "10:00", endTime: "09:00" })).status).toBe(400);
    expect((await admin.patch(url, { startTime: "10:00" })).status).toBe(400); // end would be before start
    expect((await admin.patch(url, {})).status).toBe(400);
    expect((await TimeSlot.findById(other._id)).startTime).toBe("10:30");
  });

  it("never changes the hours of a slot used by a defense", async () => {
    const slot = await makeSlot("08:30", "09:30");
    await makeDefense({ slot });
    const url = `/api/admin/time-slots/${slot._id}`;

    const res = await admin.patch(url, { startTime: "08:00" });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/used by defenses/i);
    expect((await TimeSlot.findById(slot._id)).startTime).toBe("08:30");

    // The label and the state remain editable
    expect((await admin.patch(url, { label: "Renommé", isActive: false })).status).toBe(200);
    expect((await admin.get("/api/admin/time-slots")).body.items[0].inUse).toBe(true);
  });

  it("deletes an unused slot but never a slot used by a defense", async () => {
    const free = await makeSlot("08:30", "09:30");
    const used = await makeSlot("10:30", "11:30");
    await makeDefense({ slot: used });

    expect((await admin.delete(`/api/admin/time-slots/${free._id}`)).status).toBe(200);
    expect((await admin.delete(`/api/admin/time-slots/${used._id}`)).status).toBe(409);
    expect(await TimeSlot.findById(used._id)).not.toBeNull();
    expect((await admin.delete("/api/admin/time-slots/aaaaaaaaaaaaaaaaaaaaaaaa")).status).toBe(404);
    expect((await admin.delete("/api/admin/time-slots/not-an-id")).status).toBe(400);
  });
});

describe("Jury eligibility", () => {
  it("lists every teacher with the two flags and nothing else of the record", async () => {
    const res = await admin.get("/api/admin/jury-teachers");
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);
    expect(Object.keys(res.body.items[0]).sort()).toEqual([
      "canBeJuryMember", "canBeJuryPresident", "department", "grade", "id", "name", "teacherNumber",
    ]);
    expect(JSON.stringify(res.body)).not.toMatch(/email|@test\.local/);
  });

  it("changes the two flags", async () => {
    const url = `/api/admin/jury-teachers/${fx.teacher._id}`;
    expect((await admin.patch(url, { canBeJuryMember: true, canBeJuryPresident: true })).body.teacher)
      .toMatchObject({ canBeJuryMember: true, canBeJuryPresident: true });
    expect((await admin.patch(url, { canBeJuryPresident: false })).body.teacher.canBeJuryPresident).toBe(false);
  });

  it("refuses a president who is not a member", async () => {
    const url = `/api/admin/jury-teachers/${fx.teacher._id}`;
    await admin.patch(url, { canBeJuryMember: false });
    const res = await admin.patch(url, { canBeJuryPresident: true });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/must be eligible as a jury member/i);
    expect((await Teacher.findById(fx.teacher._id)).canBeJuryPresident).toBe(false);

    // Both together, in one request, are refused too
    expect((await admin.patch(url, { canBeJuryMember: false, canBeJuryPresident: true })).status).toBe(400);
  });

  it("removes the president eligibility together with the member eligibility", async () => {
    const url = `/api/admin/jury-teachers/${fx.teacher._id}`;
    await admin.patch(url, { canBeJuryMember: true, canBeJuryPresident: true });
    const res = await admin.patch(url, { canBeJuryMember: false });
    expect(res.body.teacher).toMatchObject({ canBeJuryMember: false, canBeJuryPresident: false });
  });

  it("cannot change anything else of the institutional record", async () => {
    const url = `/api/admin/jury-teachers/${fx.teacher._id}`;
    for (const body of [
      { firstName: "Hacker" }, { email: "hacker@evil.com" }, { department: "X" },
      { canBeJuryMember: true, teacherNumber: "P999" }, {},
    ]) {
      expect((await admin.patch(url, body)).status).toBe(400);
    }
    const stored = await Teacher.findById(fx.teacher._id);
    expect(stored.firstName).toBe("Teacher1");
    expect(stored.email).toBe("teacher1@test.local");

    expect((await admin.patch("/api/admin/jury-teachers/aaaaaaaaaaaaaaaaaaaaaaaa", { canBeJuryMember: true })).status).toBe(404);
    expect((await admin.patch("/api/admin/jury-teachers/not-an-id", { canBeJuryMember: true })).status).toBe(400);
    expect((await admin.patch(url, { canBeJuryMember: "yes" })).status).toBe(400);
  });
});

describe("Resources for the scheduling form", () => {
  it("returns only what can be chosen", async () => {
    await Room.create({ name: "Salle ouverte" });
    await Room.create({ name: "Salle fermée", isActive: false });
    await makeSlot("08:30", "09:30", "Ouvert");
    const closed = await makeSlot("10:30", "11:30", "Fermé");
    await TimeSlot.updateOne({ _id: closed._id }, { $set: { isActive: false } });
    await Teacher.updateOne({ _id: fx.teacherWithoutAccount._id }, { $set: { canBeJuryMember: false } });
    await Teacher.updateOne({ _id: fx.teacher._id }, { $set: { canBeJuryPresident: true } });

    const res = await admin.get("/api/admin/defense-resources");
    expect(res.status).toBe(200);
    expect(res.body.rooms.map((room) => room.name)).toEqual(["Salle ouverte"]);
    expect(res.body.timeSlots.map((slot) => slot.label)).toEqual(["Ouvert"]);
    expect(res.body.juryTeachers).toEqual([
      { id: String(fx.teacher._id), name: "Teacher1 Test", canBePresident: true },
    ]);
  });
});

describe("Audit trail", () => {
  it("records every change with the administrator as actor", async () => {
    const { room } = (await admin.post("/api/admin/rooms", { name: "Salle audit" })).body;
    await admin.patch(`/api/admin/rooms/${room.id}`, { isActive: false });
    await admin.delete(`/api/admin/rooms/${room.id}`);
    const slot = (await admin.post("/api/admin/time-slots", { label: "Audit", startTime: "08:30", endTime: "09:30" })).body.timeSlot;
    await admin.delete(`/api/admin/time-slots/${slot.id}`);
    await admin.patch(`/api/admin/jury-teachers/${fx.teacher._id}`, { canBeJuryPresident: true });

    const actions = (await AuditLog.find({}).lean()).map((log) => log.action);
    for (const expected of [
      "room.create", "room.update", "room.delete", "timeslot.create", "timeslot.delete", "jury.update",
    ]) {
      expect(actions).toContain(expected);
    }
    const jury = await AuditLog.findOne({ action: "jury.update" }).lean();
    expect(jury.details).toMatchObject({ president: true });
    expect(String(jury.actor)).toBe(String(fx.admin._id));
  });
});
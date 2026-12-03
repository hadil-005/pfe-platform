
// =====================================================
// backend/src/seed/seed.js
// DEVELOPMENT ONLY. Erases the database and fills it with
// test data: 1 admin, 6 teachers, 12 students, subjects,
// rooms and time slots.
// Run with: npm run seed
// =====================================================

import mongoose from "mongoose";
import { env } from "../config/env.js";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { hashPassword } from "../utils/password.js";
import { ROLES, USER_STATUS, SUBJECT_STATUS, SUBJECT_DOMAINS } from "../config/constants.js";
import {
  Student, Teacher, User, Subject, Room, TimeSlot, Application,
} from "../models/index.js";

// ---------- CONFIGURATION ----------
const SEED_PASSWORD = "Pfe@Dev2026!Test"; // test accounts only, NEVER used in production
const ADMIN_EMAIL = "admin@univ.test";

const TEACHERS = [
  { teacherNumber: "ENS001", firstName: "Karim", lastName: "Benali", email: "k.benali@univ.test", grade: "Professeur", canBeJuryPresident: true },
  { teacherNumber: "ENS002", firstName: "Samira", lastName: "Haddad", email: "s.haddad@univ.test", grade: "Professeur", canBeJuryPresident: true },
  { teacherNumber: "ENS003", firstName: "Yacine", lastName: "Mansouri", email: "y.mansouri@univ.test", grade: "MCA", canBeJuryPresident: true },
  { teacherNumber: "ENS004", firstName: "Nadia", lastName: "Boudiaf", email: "n.boudiaf@univ.test", grade: "MCB", canBeJuryPresident: false },
  { teacherNumber: "ENS005", firstName: "Omar", lastName: "Khelifi", email: "o.khelifi@univ.test", grade: "MCB", canBeJuryPresident: false },
  { teacherNumber: "ENS006", firstName: "Lamia", lastName: "Zerrouki", email: "l.zerrouki@univ.test", grade: "MAA", canBeJuryPresident: false },
];

const STUDENT_NAMES = [
  ["Amine", "Cherif"],
  ["Sara", "Bouzid"],
  ["Walid", "Meziane"],
  ["Imane", "Taleb"],
  ["Rayan", "Saidi"],
  ["Meriem", "Lakhdar"],
  ["Anis", "Brahimi"],
  ["Hiba", "Guerfi"],
  ["Sofiane", "Rahmani"],
  ["Rania", "Ferhat"],
  ["Zakaria", "Djebbar"],
  ["Asma", "Hamidi"],
];

const ROOMS = [
  { name: "Salle A1", building: "Bloc A", capacity: 30 },
  { name: "Salle A2", building: "Bloc A", capacity: 30 },
  { name: "Amphi 1", building: "Bloc B", capacity: 120 },
];

const TIME_SLOTS = [
  { label: "Matin 1", startTime: "08:30", endTime: "09:30" },
  { label: "Matin 2", startTime: "09:30", endTime: "10:30" },
  { label: "Matin 3", startTime: "10:30", endTime: "11:30" },
  { label: "Après-midi 1", startTime: "13:30", endTime: "14:30" },
];



const [AI, WEB, NETWORK, INFO_SYSTEMS, DATA, EMBEDDED, SOFTWARE] = SUBJECT_DOMAINS;

// [teacher index, subject title, status, technologies, domain]
const SUBJECTS = [
  [0, "Détection de fraude par apprentissage automatique", SUBJECT_STATUS.VALIDATED, ["Python", "scikit-learn"], AI],
  [0, "Application mobile de suivi médical", SUBJECT_STATUS.VALIDATED, ["Flutter", "Firebase"], WEB],
  [1, "Plateforme e-learning adaptative", SUBJECT_STATUS.VALIDATED, ["React", "Node.js", "MongoDB"], WEB],
  [1, "Chatbot universitaire multilingue", SUBJECT_STATUS.SUBMITTED, ["NLP", "Python"], AI],
  [2, "Supervision réseau avec tableau de bord temps réel", SUBJECT_STATUS.VALIDATED, ["Grafana", "Docker"], NETWORK],
  [2, "Reconnaissance d'images médicales", SUBJECT_STATUS.DRAFT, ["PyTorch", "OpenCV"], AI],
  [3, "Système de gestion de bibliothèque", SUBJECT_STATUS.VALIDATED, ["Java", "Spring"], SOFTWARE],
  [3, "Analyse de sentiments sur les réseaux sociaux", SUBJECT_STATUS.SUBMITTED, ["Python", "BERT"], DATA],
  [4, "Détection d'intrusions réseau par apprentissage", SUBJECT_STATUS.VALIDATED, ["Python", "Suricata"], NETWORK],
  [4, "Plateforme IoT pour l'agriculture intelligente", SUBJECT_STATUS.VALIDATED, ["Arduino", "MQTT"], EMBEDDED],
  [5, "Tableau de bord décisionnel pour l'université", SUBJECT_STATUS.VALIDATED, ["Power BI", "SQL"], DATA],
  [5, "Application web de gestion des stages", SUBJECT_STATUS.VALIDATED, ["Vue.js", "Express"], INFO_SYSTEMS],
];
// -----------------------------------

// [student index, subject title, motivation]
const APPLICATIONS = [
  [0, "Détection de fraude par apprentissage automatique", "Je souhaite travailler sur la détection de fraude, domaine qui m'intéresse depuis mon stage."],
  [0, "Détection d'intrusions réseau par apprentissage", "Ce sujet combine mes deux centres d'intérêt : la sécurité et l'apprentissage automatique."],
  [1, "Détection de fraude par apprentissage automatique", "J'ai suivi le module d'apprentissage automatique et je voudrais l'appliquer à un cas réel."],
  [2, "Plateforme e-learning adaptative", "Je suis motivé par le développement web et l'éducation."],
];


if (env.isProduction) {
  console.error("[SEED] Refusing to run in production.");
  process.exit(1);
}

function buildSubject(teacherId, title, status, technologies, domain) {
  return {
    teacher: teacherId,
    title,
    domain,
    description: `Description détaillée du sujet : ${title}.`,
    problem: `Problématique à résoudre dans le cadre du sujet : ${title}.`,
    objectives: "Concevoir, développer et évaluer une solution complète.",
    technologies,
    maxStudents: 1,
    status,
  };
}

async function run() {
  await connectDatabase();

  // Wait for Mongoose's automatic index creation, then wipe everything
  const modelNames = mongoose.modelNames();
  await Promise.all(modelNames.map((name) => mongoose.model(name).init()));
  await mongoose.connection.dropDatabase();

  // Re-create collections and indexes (the unique rules!)
  for (const name of modelNames) {
    const model = mongoose.model(name);
    await model.createCollection();
    await model.syncIndexes();
  }

  const passwordHash = await hashPassword(SEED_PASSWORD); // hashed once, reused

  // Institutional records
  const teachers = await Teacher.insertMany(
    TEACHERS.map((t) => ({
      ...t,
      department: "Informatique",
      canBeJuryMember: true,
    }))
  );

  const students = await Student.insertMany(
    STUDENT_NAMES.map(([firstName, lastName], i) => ({
      studentNumber: `E2026${String(i + 1).padStart(3, "0")}`,
      firstName,
      lastName,
      email: `${firstName}.${lastName}@etu.univ.test`.toLowerCase(),
      formation: "Master 2 Informatique",
      specialty:
        i % 2 === 0
          ? "Génie Logiciel"
          : "Intelligence Artificielle",
      group: i < 6 ? "G1" : "G2",
    }))
  );

  // Accounts: 1 admin, 6 teachers, 12 students
  // (the last student is not activated yet)
  const accounts = [
    {
      email: ADMIN_EMAIL,
      passwordHash,
      role: ROLES.ADMIN,
      status: USER_STATUS.ACTIVE,
      displayName: "Administration PFE",
    },

    ...teachers.map((t) => ({
      email: t.email,
      passwordHash,
      role: ROLES.TEACHER,
      status: USER_STATUS.ACTIVE,
      teacher: t._id,
    })),

    ...students.map((s, i) => {
      const isLast = i === students.length - 1;

      return {
        email: s.email,
        role: ROLES.STUDENT,
        student: s._id,
        status: isLast ? USER_STATUS.PENDING : USER_STATUS.ACTIVE,
        ...(isLast ? {} : { passwordHash }),
      };
    }),
  ];

  await User.create(accounts);

   // Each subject takes the next free quota slot of its teacher (1, 2, 3)
  const slotCounters = {};
  const subjects = await Subject.insertMany(
    SUBJECTS.map(([teacherIndex, title, status, technologies, domain]) => {
      slotCounters[teacherIndex] = (slotCounters[teacherIndex] || 0) + 1;
      return {
        ...buildSubject(teachers[teacherIndex]._id, title, status, technologies, domain),
        slot: slotCounters[teacherIndex],
      };
    })
  );

  // A few pending applications (to try the teacher pages from Day 14)
  const subjectByTitle = new Map(subjects.map((subject) => [subject.title, subject]));
  const applicationSlots = {};
  await Application.insertMany(
    APPLICATIONS.map(([studentIndex, title, motivation]) => {
      applicationSlots[studentIndex] = (applicationSlots[studentIndex] || 0) + 1;
      return {
        student: students[studentIndex]._id,
        subject: subjectByTitle.get(title)._id,
        motivation,
        slot: applicationSlots[studentIndex],
      };
    })
  );
  
  await Room.insertMany(ROOMS);
  await TimeSlot.insertMany(TIME_SLOTS);

  console.log("\n[SEED] Done.");
  console.log(
    `  Teachers: ${teachers.length} | Students: ${students.length} | Subjects: ${SUBJECTS.length}`
  );

  console.log("\n  Test accounts (same password for all):");
  console.log(`    Admin   : ${ADMIN_EMAIL}`);
  console.log(`    Teacher : ${TEACHERS[0].email}`);
  console.log(`    Student : ${students[0].email}`);
  console.log(`    Password: ${SEED_PASSWORD}\n`);

  await disconnectDatabase();
}

run().catch(async (error) => {
  console.error("[SEED] Failed:", error);
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});

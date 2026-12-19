// =====================================================
// backend/src/services/notificationEvents.service.js
// All the notification TEXTS and the events that trigger them.
// Every function is wrapped in safely(): it never throws.
// Texts never contain a file name, a document content or a private
// comment: they point to the page where the details are.
// =====================================================

import { DOCUMENT_TYPE } from "../config/constants.js";
import { Student } from "../models/index.js";
import { isDossierComplete } from "./dossier.service.js";
import {
  createNotifications, findAdminUserIds, findStudentUserIds, findTeacherUserIds, safely,
} from "./notification.service.js";
import { Teacher } from "../models/index.js";
import { Defense } from "../models/index.js";

// ---------- TEXTS ----------
export const DOCUMENT_LABELS_FR = Object.freeze({
  [DOCUMENT_TYPE.DEFENSE_AUTHORIZATION]: "Autorisation de soutenance",
  [DOCUMENT_TYPE.FINAL_THESIS]: "Mémoire final",
  [DOCUMENT_TYPE.PLAGIARISM_REPORT]: "Rapport de plagiat",
  [DOCUMENT_TYPE.DEFENSE_REPORT]: "Rapport de soutenance",
});

// What the teacher is told when the administration decides about his subject
const SUBJECT_DECISIONS = {
  request_changes: {
    title: "Modifications demandées",
    text: "l'administration demande des modifications. Consultez son commentaire.",
  },
  validate: {
    title: "Sujet validé",
    text: "votre sujet est validé et publié : les étudiants peuvent candidater.",
  },
  refuse: { title: "Sujet refusé", text: "votre sujet a été refusé. Consultez le motif." },
  close: { title: "Sujet clôturé", text: "votre sujet n'est plus ouvert aux candidatures." },
};
// -----------------------------------

const fullName = (person) => `${person.firstName} ${person.lastName}`;
const short = (text, max = 120) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

// A teacher submitted a subject / the administration decided about it
export const notifySubjectTransition = ({ action, subject }) =>
  safely(async () => {
    if (action === "submit") {
      const teacher = await Teacher.findById(subject.teacher).select("firstName lastName").lean();
      await createNotifications(await findAdminUserIds(), {
        type: "subject_submitted",
        title: "Nouveau sujet à vérifier",
        message: `« ${short(subject.title)} » a été soumis par ${teacher ? fullName(teacher) : "un enseignant"}.`,
        link: `/admin/sujets/${subject._id}`,
      });
      return;
    }

    const decision = SUBJECT_DECISIONS[action];
    if (!decision) return; // other moves (start_review) do not notify
    await createNotifications(await findTeacherUserIds(subject.teacher), {
      type: `subject_${action}`,
      title: decision.title,
      message: `« ${short(subject.title)} » : ${decision.text}`,
      link: `/enseignant/sujets/${subject._id}`,
    });
  });

// A student applied: the teacher of the subject is told
// student: the logged-in student (with firstName, lastName); subject: { title, teacher }
export const notifyApplicationReceived = ({ student, subject }) =>
  safely(async () => {
    await createNotifications(await findTeacherUserIds(subject.teacher), {
      type: "application_received",
      title: "Nouvelle candidature",
      message: `${fullName(student)} a candidaté à « ${short(subject.title)} ».`,
      link: "/enseignant/candidatures",
    });
  });

// The teacher accepted or refused: the student is told
// application: loaded with its subject (title) and its student id
export const notifyApplicationDecision = ({ application, accepted }) =>
  safely(async () => {
    const title = short(application.subject.title);
    await createNotifications(await findStudentUserIds(application.student), accepted
      ? {
          type: "application_accepted",
          title: "Candidature acceptée",
          message: `Votre candidature à « ${title} » a été acceptée : vous êtes affecté(e) à ce sujet.`,
          link: "/etudiant/projet",
        }
      : {
          type: "application_refused",
          title: "Candidature refusée",
          message: `Votre candidature à « ${title} » a été refusée.`,
          link: "/etudiant/candidatures",
        });
  });

// A document was deposited (first version or replacement)
export const notifyDocumentDeposited = ({ assignment, type, replaced }) =>
  safely(async () => {
    // The supervisor deposited the authorization: the student can now deposit
    if (type === DOCUMENT_TYPE.DEFENSE_AUTHORIZATION) {
      await createNotifications(await findStudentUserIds(assignment.student), {
        type: "document_authorization",
        title: replaced ? "Autorisation de soutenance mise à jour" : "Autorisation de soutenance déposée",
        message: replaced
          ? "Votre encadrant a déposé une nouvelle version de l'autorisation de soutenance."
          : "Votre encadrant a déposé l'autorisation de soutenance. Vous pouvez maintenant déposer votre mémoire final et votre rapport de plagiat.",
        link: "/etudiant/documents",
      });
      return;
    }

    // The student deposited a document: the supervisor is told
    const student = await Student.findById(assignment.student).select("firstName lastName").lean();
    const name = student ? fullName(student) : "Un étudiant";
    const label = DOCUMENT_LABELS_FR[type];
    await createNotifications(await findTeacherUserIds(assignment.teacher), {
      type: "document_deposited",
      title: replaced ? "Nouvelle version déposée" : "Document déposé",
      message: replaced
        ? `${name} a déposé une nouvelle version : ${label}.`
        : `${name} a déposé : ${label}.`,
      link: "/enseignant/documents",
    });

    // The third document just arrived: the administration can schedule the defense
    // (a replacement completes nothing, so it does not notify again)
    if (!replaced && (await isDossierComplete(assignment._id))) {
      await createNotifications(await findAdminUserIds(), {
        type: "dossier_complete",
        title: "Dossier complet",
        message: `Le dossier de ${name} est complet : la soutenance peut être programmée.`,
        link: "/admin/dossiers",
        reference: String(assignment._id),
      });
    }
  });

// An administrator removed a document: the student and the supervisor are told
export const notifyDocumentRemoved = ({ document }) =>
  safely(async () => {
    const label = DOCUMENT_LABELS_FR[document.type];
    const base = {
      type: "document_removed",
      title: "Document retiré",
      message: `L'administration a retiré le document « ${label} » de votre dossier. Il doit être déposé à nouveau.`,
    };
    await createNotifications(await findStudentUserIds(document.student), { ...base, link: "/etudiant/documents" });
    await createNotifications(await findTeacherUserIds(document.supervisor), { ...base, link: "/enseignant/documents" });
  });
  // ---------- Defenses ----------
const DAY_FORMAT = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });
const JURY_ROLE_LABELS = { president: "président du jury", member: "membre du jury" };

// kind: "scheduled" | "updated" | "cancelled"
// The student, the supervisor and every jury member are told (date, hours, place).
export const notifyDefenseChange = ({ defenseId, kind }) =>
  safely(async () => {
    const defense = await Defense.findById(defenseId)
      .populate("student", "firstName lastName")
      .populate("timeSlot", "startTime endTime")
      .populate("room", "name")
      .populate("jury.teacher", "firstName lastName")
      .lean();
    if (!defense || !defense.student) return;

    const day = DAY_FORMAT.format(defense.date);
    const hours = defense.timeSlot ? `de ${defense.timeSlot.startTime} à ${defense.timeSlot.endTime}` : "";
    const place = defense.room ? ` Lieu : ${defense.room.name}.` : "";
    const studentName = fullName(defense.student);

    const texts = {
      scheduled: {
        title: "Soutenance programmée",
        student: `Votre soutenance de PFE est programmée le ${day}, ${hours}.${place}`,
        teacher: `La soutenance de ${studentName} est programmée le ${day}, ${hours}.${place}`,
      },
      updated: {
        title: "Soutenance modifiée",
        student: `Votre soutenance de PFE a été modifiée : elle aura lieu le ${day}, ${hours}.${place}`,
        teacher: `La soutenance de ${studentName} a été modifiée : elle aura lieu le ${day}, ${hours}.${place}`,
      },
      cancelled: {
        title: "Soutenance annulée",
        student: `Votre soutenance de PFE prévue le ${day} a été annulée.`,
        teacher: `La soutenance de ${studentName} prévue le ${day} a été annulée.`,
      },
    };
    const text = texts[kind];
    if (!text) return;
    const base = { type: `defense_${kind}`, title: text.title, reference: String(defense._id) };

    await createNotifications(await findStudentUserIds(defense.student._id), {
      ...base, message: text.student, link: "/etudiant/soutenance",
    });

    // One notification per teacher, with all his roles
    const roles = new Map();
    const addRole = (teacherId, label) => {
      const key = String(teacherId);
      roles.set(key, [...(roles.get(key) ?? []), label]);
    };
    addRole(defense.supervisor, "encadrant");
    for (const member of defense.jury) {
      if (member.teacher) addRole(member.teacher._id, JURY_ROLE_LABELS[member.role]);
    }
    for (const [teacherId, labels] of roles) {
      await createNotifications(await findTeacherUserIds(teacherId), {
        ...base,
        message: kind === "cancelled" ? text.teacher : `${text.teacher} Votre rôle : ${labels.join(", ")}.`,
        link: "/enseignant/soutenances",
      });
    }
  });
  
// The defense report was deposited: administrators and supervisor are told,
// but not the person who deposited it.
export const notifyDefenseReport = ({ defenseId, depositorId }) =>
  safely(async () => {
    const defense = await Defense.findById(defenseId)
      .populate("student", "firstName lastName")
      .lean();

    if (!defense?.student) return;

    const others = (userIds) =>
      userIds.filter((id) => String(id) !== String(depositorId));

    const base = {
      type: "defense_report",
      title: "Rapport de soutenance déposé",
      message: `Le rapport de soutenance de ${fullName(defense.student)} a été déposé.`,
      reference: String(defense._id),
    };

    await createNotifications(others(await findAdminUserIds()), {
      ...base,
      link: "/admin/soutenances",
    });

    await createNotifications(others(await findTeacherUserIds(defense.supervisor)), {
      ...base,
      link: "/enseignant/soutenances",
    });
  });

// The dossier was archived: the student and the supervisor are told.
export const notifyDefenseArchived = ({ defenseId }) =>
  safely(async () => {
    const defense = await Defense.findById(defenseId)
      .populate("student", "firstName lastName")
      .lean();

    if (!defense?.student) return;

    const base = {
      type: "defense_archived",
      title: "Dossier de PFE archivé",
      reference: String(defense._id),
    };

    await createNotifications(await findStudentUserIds(defense.student._id), {
      ...base,
      message: "Votre soutenance est terminée et votre dossier de PFE a été archivé.",
      link: "/etudiant/soutenance",
    });

    await createNotifications(await findTeacherUserIds(defense.supervisor), {
      ...base,
      message: `Le dossier de PFE de ${fullName(defense.student)} a été archivé.`,
      link: "/enseignant/soutenances",
    });
  });

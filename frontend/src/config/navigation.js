// =====================================================
// frontend/src/config/navigation.js
// The menu of each interface (admin, teacher, student).
// "day" = the day of our plan when the page gets built.
// =====================================================

import {
  LayoutDashboard, ClipboardCheck, Users, FolderCheck, CalendarDays,
  Settings, ScrollText, BookOpen, Send, GraduationCap, FileText,
  Presentation, Lightbulb, Inbox, DoorOpen,Archive,
} from "lucide-react";

export const ROLE_HOME = Object.freeze({
  admin: "/admin",
  teacher: "/enseignant",
  student: "/etudiant",
});

export const NAVIGATION = Object.freeze({
  admin: [
    { label: "Tableau de bord", to: "/admin", icon: LayoutDashboard, end: true, day: 25 },
    { label: "Sujets à valider", to: "/admin/sujets", icon: ClipboardCheck, day: 10 },
    { label: "Affectations", to: "/admin/affectations", icon: Users, day: 16 },
    { label: "Dossiers", to: "/admin/dossiers", icon: FolderCheck, day: 20 },
    { label: "Soutenances", to: "/admin/soutenances", icon: CalendarDays, day: 23 },
    { label: "Salles et jurys", to: "/admin/ressources", icon: DoorOpen, day: 21 },
    { label: "Comptes", to: "/admin/comptes", icon: Settings, day: 25 },
    { label: "Journal d'audit", to: "/admin/audit", icon: ScrollText, day: 26 },
    { label: "Archives", to: "/admin/archives", icon: Archive, day: 24 },
  ],
  teacher: [
    { label: "Tableau de bord", to: "/enseignant", icon: LayoutDashboard, end: true, day: 15 },
    { label: "Mes sujets", to: "/enseignant/sujets", icon: Lightbulb, day: 9 },
    { label: "Candidatures", to: "/enseignant/candidatures", icon: Inbox, day: 15 },
    { label: "Mes étudiants", to: "/enseignant/etudiants", icon: GraduationCap, day: 15 },
    { label: "Documents", to: "/enseignant/documents", icon: FileText, day: 19 },
    { label: "Soutenances", to: "/enseignant/soutenances", icon: Presentation, day: 23 },
  ],
  student: [
    { label: "Tableau de bord", to: "/etudiant", icon: LayoutDashboard, end: true, day: 15 },
    { label: "Catalogue des sujets", to: "/etudiant/catalogue", icon: BookOpen, day: 12 },
    { label: "Mes candidatures", to: "/etudiant/candidatures", icon: Send, day: 15 },
    { label: "Mon projet", to: "/etudiant/projet", icon: Lightbulb, day: 15 },
    { label: "Mes documents", to: "/etudiant/documents", icon: FileText, day: 19 },
    { label: "Ma soutenance", to: "/etudiant/soutenance", icon: Presentation, day: 23 },
  ],
});

// =====================================================
// frontend/src/App.jsx
// The map of all pages.
//  - public pages : login, first login, forgot password, activation, reset
//  - one protected area per role (RequireRole + RoleShell)
// Pages not built yet use <PlaceholderPage/>. To plug a real page,
// add it to REAL_PAGES (pages of the menu) or EXTRA_ROUTES (other pages).

// =====================================================

import { Routes, Route } from "react-router-dom";
import RoleShell from "./components/layout/RoleShell.jsx";
import RequireRole from "./components/auth/RequireRole.jsx";
import PublicOnly from "./components/auth/PublicOnly.jsx";
import RootRedirect from "./components/auth/RootRedirect.jsx";
import LoginPage from "./pages/auth/LoginPage.jsx";
import { RequestActivationPage, ForgotPasswordPage } from "./pages/auth/EmailRequestPages.jsx";
import SetPasswordPage from "./pages/auth/SetPasswordPage.jsx";
import TeacherSubjectsPage from "./pages/teacher/TeacherSubjectsPage.jsx";
import SubjectFormPage from "./pages/teacher/SubjectFormPage.jsx";
import SubjectDetailPage from "./pages/teacher/SubjectDetailPage.jsx";
import PlaceholderPage from "./pages/PlaceholderPage.jsx";
import NotFound from "./pages/NotFound.jsx";
import { NAVIGATION, ROLE_HOME } from "./config/navigation.js";
import AdminSubjectsPage from "./pages/admin/AdminSubjectsPage.jsx";
import AdminSubjectReviewPage from "./pages/admin/AdminSubjectReviewPage.jsx";
import CataloguePage from "./pages/student/CataloguePage.jsx";
import CatalogueDetailPage from "./pages/student/CatalogueDetailPage.jsx";
import StudentDashboardPage from "./pages/student/StudentDashboardPage.jsx";
import MyApplicationsPage from "./pages/student/MyApplicationsPage.jsx";
import MyProjectPage from "./pages/student/MyProjectPage.jsx";
import TeacherDashboardPage from "./pages/teacher/TeacherDashboardPage.jsx";
import TeacherApplicationsPage from "./pages/teacher/TeacherApplicationsPage.jsx";
import TeacherStudentsPage from "./pages/teacher/TeacherStudentsPage.jsx";
import AdminAssignmentsPage from "./pages/admin/AdminAssignmentsPage.jsx";
import MyDocumentsPage from "./pages/student/MyDocumentsPage.jsx";
import TeacherDocumentsPage from "./pages/teacher/TeacherDocumentsPage.jsx";
import NotificationsPage from "./pages/NotificationsPage.jsx";
import AdminDossiersPage from "./pages/admin/AdminDossiersPage.jsx";
import AdminResourcesPage from "./pages/admin/AdminResourcesPage.jsx";
import AdminDefensesPage from "./pages/admin/AdminDefensesPage.jsx";
import DefenseFormPage from "./pages/admin/DefenseFormPage.jsx";
import MyDefensePage from "./pages/student/MyDefensePage.jsx";
import TeacherDefensesPage from "./pages/teacher/TeacherDefensesPage.jsx";
import AdminArchivePage from "./pages/admin/AdminArchivePage.jsx";
import AdminDashboardPage from "./pages/admin/AdminDashboardPage.jsx";
import AdminAccountsPage from "./pages/admin/AdminAccountsPage.jsx";
import AdminAuditPage from "./pages/admin/AdminAuditPage.jsx";
// ---------- REAL PAGES ----------
// Pages that are in the menu: address -> page
const REAL_PAGES = {
  "/admin/sujets": <AdminSubjectsPage />,
  "/enseignant": <TeacherDashboardPage />,
  "/enseignant/sujets": <TeacherSubjectsPage />,
  "/enseignant/candidatures": <TeacherApplicationsPage />,
  "/enseignant/etudiants": <TeacherStudentsPage />,
  "/etudiant": <StudentDashboardPage />,
  "/etudiant/catalogue": <CataloguePage />,
  "/etudiant/candidatures": <MyApplicationsPage />,
  "/etudiant/projet": <MyProjectPage />,
  "/admin/affectations": <AdminAssignmentsPage />,
  "/enseignant/documents": <TeacherDocumentsPage />,
  "/etudiant/documents": <MyDocumentsPage />,
  "/admin/dossiers": <AdminDossiersPage />,
  "/admin/ressources": <AdminResourcesPage />,
  "/admin/soutenances": <AdminDefensesPage />,
  "/enseignant/soutenances": <TeacherDefensesPage />,
  "/etudiant/soutenance": <MyDefensePage />,
  "/admin/archives": <AdminArchivePage />,
  "/admin": <AdminDashboardPage />,
  "/admin/comptes": <AdminAccountsPage />,
  "/admin/audit": <AdminAuditPage />,
};
// Pages that are NOT in the menu: addresses relative to the role's home
const EXTRA_ROUTES = {
  teacher: [
    { path: "sujets/nouveau", element: <SubjectFormPage mode="create" /> },
    { path: "sujets/:id", element: <SubjectDetailPage /> },
    { path: "sujets/:id/modifier", element: <SubjectFormPage mode="edit" /> },
    { path: "notifications", element: <NotificationsPage /> },
  ],
  admin: [
    { path: "sujets/:id", element: <AdminSubjectReviewPage /> },
    { path: "notifications", element: <NotificationsPage /> },
    { path: "soutenances/nouvelle", element: <DefenseFormPage mode="create" /> },
    { path: "soutenances/:id/modifier", element: <DefenseFormPage mode="edit" /> },
  ],
  student: [
    { path: "catalogue/:id", element: <CatalogueDetailPage /> },
    { path: "notifications", element: <NotificationsPage /> },
  ],
};
// --------------------------------

// Builds the protected routes of one interface from its menu definition
function buildRoleRoutes(role) {
  const home = ROLE_HOME[role];
  const items = NAVIGATION[role];

  return (
    <Route key={role} element={<RequireRole role={role} />}>
      <Route path={home} element={<RoleShell role={role} />}>
        {items.map((item) => {
          const page = REAL_PAGES[item.to] ?? (
            <PlaceholderPage title={item.label} day={item.day} showProcess={item.to === home} />
          );
          return item.to === home ? (
            <Route key={item.to} index element={page} />
          ) : (
            <Route key={item.to} path={item.to.slice(home.length + 1)} element={page} />
          );
        })}
        {(EXTRA_ROUTES[role] ?? []).map(({ path, element }) => (
          <Route key={path} path={path} element={element} />
        ))}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Route>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />

      {/* Pages for people who are NOT logged in */}
      <Route element={<PublicOnly />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/request-activation" element={<RequestActivationPage />} />
      </Route>

      {/* Pages opened from the links sent by email (the backend builds these addresses) */}
      <Route path="/activate" element={<SetPasswordPage mode="activate" />} />
      <Route path="/reset-password" element={<SetPasswordPage mode="reset" />} />

      {/* One protected interface per role */}
      {buildRoleRoutes("admin")}
      {buildRoleRoutes("teacher")}
      {buildRoleRoutes("student")}

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

// =====================================================
// frontend/src/components/ui/Alert.jsx
// tone: "error" | "success" | "info"
// Errors are announced immediately by screen readers (role="alert").
// =====================================================

export default function Alert({ tone = "info", children, className = "" }) {
  return (
    <div
      className={`alert alert--${tone} ${className}`.trim()}
      role={tone === "error" ? "alert" : "status"}
    >
      {children}
    </div>
  );
}
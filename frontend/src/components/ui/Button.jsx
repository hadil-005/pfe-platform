// =====================================================
// frontend/src/components/ui/Button.jsx
// <Button variant="primary|secondary|ghost|danger" size="sm|md|lg" icon={Icon}>
// Use as={Link} to get a link that looks like a button.
// =====================================================

export default function Button({
  as: Component = "button",
  variant = "primary",
  size = "md",
  icon: Icon,
  className = "",
  children,
  ...props
}) {
  // A real <button> inside a form would submit it by default: we choose "button"
  const typeProps = Component === "button" ? { type: "button" } : {};

  return (
    <Component
      className={`btn btn--${variant} btn--${size} ${className}`.trim()}
      {...typeProps}
      {...props}
    >
      {Icon && <Icon size={18} aria-hidden="true" />}
      {children}
    </Component>
  );
}
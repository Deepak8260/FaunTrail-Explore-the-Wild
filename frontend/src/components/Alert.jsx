// variant: 'error' | 'success' | 'info'. Errors are announced immediately (role=alert); the others politely (role=status).
export default function Alert({ variant = 'info', children, ...rest }) {
  return <div className={`alert alert--${variant}`} role={variant === 'error' ? 'alert' : 'status'} {...rest}>{children}</div>;
}

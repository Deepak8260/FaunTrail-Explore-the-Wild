export default function Placeholder({ title, children }) {
  return (
    <section className="placeholder">
      <h1>{title}</h1>
      <p>{children || 'This page will be implemented in a later phase.'}</p>
    </section>
  );
}

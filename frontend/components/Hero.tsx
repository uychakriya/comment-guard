export default function Hero({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="hero">
      <h1>{title}</h1>
      <p>{children}</p>
    </div>
  );
}

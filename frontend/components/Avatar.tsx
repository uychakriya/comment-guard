/** The first letter of a name in a circle. Decorative: the name is always written next to it. */
export default function Avatar({ name }: { name: string }) {
  return (
    <span className="avatar" aria-hidden="true">
      {[...name][0]?.toUpperCase()}
    </span>
  );
}

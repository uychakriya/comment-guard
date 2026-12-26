const PATHS = {
  comment: "M4 5h16v11H11l-5 4v-4H4z",
  comments: "M3 4h13v9H9l-4 3v-3H3zM19 9h2v8h-2v3l-4-3h-4",
  inbox: "M4 13 7 5h10l3 8v6H4zM4 13h5l1.5 2.5h3L15 13h5",
  post: "M4 4h16v16H4zM4 14l4.5-4 4 4 3-2.5L20 15",
  chart: "M5 20v-7M12 20V4M19 20v-11",
  toxic: "M12 4 2.5 20h19zM12 10v4M12 17v.5",
  spam: "M4 10v4h4l8 5V5l-8 5zM20 9.5v5",
  hidden: "M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM4 20 20 4",
  ok: "M4 12.5 9.5 18 20 6.5",
  intent:
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 16.5v.5",
};

export type IconName = keyof typeof PATHS;

/** Decorative only: always sits next to a text label. */
export default function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

const paths = {
  close: "m6 6 12 12M18 6 6 18",
  menu: "M4 6h16M4 12h16M4 18h16",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  upload: "M12 15V3m-4 4 4-4 4 4M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5",
  send: "M12 19V5m-6 6 6-6 6 6",
  chevron: "m6 9 6 6 6-6",
  more: "M12 5h.01M12 12h.01M12 19h.01",
  link: "m10 13 4-4m-6 7-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 8a3.5 3.5 0 0 0 5 0l4-4a3.5 3.5 0 0 0-5-5l-1 1",
  paste: "M9 4h6v4H9zM9 6H6v15h12V6h-3m-6 6h6m-6 4h6",
};
export function ControlIcon({
  name,
  size = 18,
}: {
  name: keyof typeof paths;
  size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "more" ? 3 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="block shrink-0"
    >
      <path d={paths[name]} />
    </svg>
  );
}

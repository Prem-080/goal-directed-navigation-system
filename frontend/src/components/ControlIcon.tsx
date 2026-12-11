const paths = {
  search: "m20 20-4-4m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  history: "M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z",
  doc: "M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6",
  space: "m12 3 8 4v10l-8 4-8-4V7zm0 8 8-4m-8 4L4 7m8 4v10",
  feedback: "M20 4H4v13h4l4 4v-4h8zM8 9h8m-8 4h5",
  guide:
    "M6 3h13v18H7a3 3 0 0 1-3-3V6a3 3 0 0 1 2-3zm-2 15a3 3 0 0 1 3-3h12M8 7h7",
  phone:
    "M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm3 14h2",
  extension:
    "M4 4h6a2 2 0 1 1 4 0h6v6a2 2 0 1 0 0 4v6h-6a2 2 0 1 0-4 0H4v-6a2 2 0 1 0 0-4z",
  settings:
    "M10 3h4l.6 2.6 2 .9L19 5.4l2 3.4-1.8 1.8v2.8l1.8 1.8-2 3.4-2.4-1.1-2 .9L14 21h-4l-.6-2.6-2-.9L5 18.6l-2-3.4 1.8-1.8v-2.8L3 8.8l2-3.4 2.4 1.1 2-.9L10 3zm2 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  account:
    "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m12-14a4 4 0 1 1-8 0 4 4 0 0 1 8 0z",
  moon: "M20.8 13.3A9 9 0 0 1 10.7 3.2 9 9 0 1 0 20.8 13.3z",
  database:
    "M20 6c0 2-3.6 3.5-8 3.5S4 8 4 6m16 0c0-2-3.6-3.5-8-3.5S4 4 4 6m16 0v12c0 2-3.6 3.5-8 3.5S4 20 4 18V6m16 6c0 2-3.6 3.5-8 3.5S4 14 4 12",
  logout: "M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5m5-12 4 4-4 4m4-4H9",
  left: "m15 6-6 6 6 6",
  right: "m9 6 6 6-6 6",
  external: "M13 5h6v6m0-6-9 9m8-1v6H5V6h6",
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
  className = "",
}: {
  name: keyof typeof paths;
  size?: number;
  className?: string;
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
      className={`block shrink-0 ${className}`}
    >
      <path d={paths[name]} />
    </svg>
  );
}

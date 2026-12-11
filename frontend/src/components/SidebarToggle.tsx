export function SidebarToggle({
  open,
  onClick,
  className = "",
  controls,
}: {
  open: boolean;
  onClick: () => void;
  className?: string;
  controls?: string;
}) {
  return (
    <button
      type="button"
      aria-label={open ? "Close sidebar" : "Open sidebar"}
      aria-expanded={controls ? open : undefined}
      aria-controls={controls}
      onClick={onClick}
      className={`grid size-10 shrink-0 place-items-center rounded-lg text-neutral-600 hover:bg-neutral-200 focus-visible:bg-neutral-200 focus-visible:outline-2 focus-visible:outline-indigo-500 ${className}`}
    >
      <span
        aria-hidden="true"
        className={`size-[18px] bg-current [mask:url('/assets/sidebar-collapse.png')_center/contain_no-repeat] ${open ? "" : "rotate-180"}`}
      />
    </button>
  );
}


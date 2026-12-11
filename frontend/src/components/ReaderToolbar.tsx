import type { ReactNode } from "react";
import { Button } from "./Button";
import { ControlIcon } from "./ControlIcon";
import { OverflowMenu, menuItemClass } from "./OverflowMenu";

const zoomPresets = [50, 75, 100, 125, 150, 200, 300];
const clampZoom = (value: number) =>
  Math.min(300, Math.max(25, Math.round(value)));

export function ReaderToolbar({
  format,
  sectionNavigation = false,
  pageCount,
  currentPage,
  jump,
  layout,
  setLayout,
  zoom,
  zoomPercent,
  changeZoom,
  children,
}: {
  format: string;
  sectionNavigation?: boolean;
  pageCount: number;
  currentPage: number;
  jump: (page: number) => void;
  layout: string;
  setLayout: (layout: "continuous" | "single") => void;
  zoom: string;
  zoomPercent: number;
  changeZoom: (zoom: string) => void;
  children: ReactNode;
}) {
  return (
    <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-center gap-2 border-b border-neutral-200 bg-white px-2 py-1.5">
      <Button
        size="sm"
        variant="secondary"
        disabled={!pageCount || currentPage <= 1}
        onClick={() => jump(currentPage - 1)}
      >
        <ControlIcon name="left" size={16} /> Previous
      </Button>
      <span className="text-sm">
        {pageCount
          ? `${sectionNavigation ? "Passage " : ""}${currentPage} / ${pageCount}`
          : format}
      </span>
      <Button
        size="sm"
        variant="secondary"
        disabled={!pageCount || currentPage >= pageCount}
        onClick={() => jump(currentPage + 1)}
      >
        Next <ControlIcon name="right" size={16} />
      </Button>
      {!sectionNavigation && (
        <select
          aria-label={format + " reading mode"}
          value={layout}
          onChange={(event) =>
            setLayout(event.target.value === "single" ? "single" : "continuous")
          }
          className="min-h-9 rounded-lg border border-neutral-200 bg-white px-2 text-sm"
        >
          <option value="continuous">Continuous</option>
          <option value="single">Single page</option>
        </select>
      )}
      <OverflowMenu
        label={format + " zoom"}
        trigger={
          <>
            <span>
              {zoom === "width"
                ? "Fit width"
                : zoom === "page"
                  ? "Fit page"
                  : `${zoom}%`}
            </span>
            <ControlIcon name="chevron" size={15} />
          </>
        }
      >
        <div className="mb-1 flex items-center gap-1 border-b border-neutral-200 px-2 py-1 text-sm">
          <span className="mr-auto tabular-nums" aria-label="Current zoom">
            {zoomPercent || 100}%
          </span>
          <button
            data-keep-open
            type="button"
            aria-label="Zoom out"
            disabled={!pageCount || zoomPercent <= 25}
            onClick={() => changeZoom(String(clampZoom(zoomPercent - 10)))}
            className="grid size-8 place-items-center rounded-lg border border-neutral-200 disabled:opacity-40"
          >
            <ControlIcon name="minus" size={16} />
          </button>
          <button
            data-keep-open
            type="button"
            aria-label="Zoom in"
            disabled={!pageCount || zoomPercent >= 300}
            onClick={() => changeZoom(String(clampZoom(zoomPercent + 10)))}
            className="grid size-8 place-items-center rounded-lg border border-neutral-200 disabled:opacity-40"
          >
            <ControlIcon name="plus" size={16} />
          </button>
        </div>
        {[
          ["width", "Fit width"],
          ...(!sectionNavigation ? [["page", "Fit page"]] : []),
          ...zoomPresets.map((value) => [String(value), `${value}%`]),
        ].map(([value, label]) => (
          <button
            type="button"
            key={value}
            aria-pressed={zoom === value}
            disabled={!pageCount}
            onClick={() => changeZoom(value)}
            className={
              menuItemClass +
              " aria-pressed:bg-indigo-50 aria-pressed:font-semibold disabled:opacity-50"
            }
          >
            {label}
          </button>
        ))}
      </OverflowMenu>
      <div className="ml-auto">
        <OverflowMenu label={format + " viewer options"}>
          {children}
        </OverflowMenu>
      </div>
    </div>
  );
}

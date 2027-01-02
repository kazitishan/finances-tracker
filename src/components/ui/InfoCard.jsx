"use client";

import { useState } from "react";
import Image from "next/image";
import { ArrowUpRightIcon, ChevronDownIcon, PencilIcon } from "@/components/ui/icons";
import ProgressBar from "@/components/ui/ProgressBar";
import { linkHref } from "@/lib/formUtils";

// Header layout shared by every card: subtitle for identifying details, tags for categories
// (strings, or { label, tone: "danger" } for warnings), and an optional `stat` ({ label, value, caption, lines, progress }) for the single key figure,
// shown in the header and again on its own line when expanded. `lines` ([{ label, value }]) add up to it, and are shown above it when expanded.
// `progress` (0 to 1) draws a bar under it in the header.
// `muted` greys the card out, for an item that isn't in use now; `action` is an extra button, before Edit.
// Edit and `action` show only while the card is expanded.
// `nested` makes it a compact row inside another card, with a line above it instead of a border around it.
function InfoCard({ image, imageAlt, title, subtitle, tags = [], stat, link, nested = false, muted = false, action, onEdit, children }) {
    const [expanded, setExpanded] = useState(false);

    return (
        <div className={nested ? "border-t border-[var(--border)]" : "card"} data-muted={muted}>
            <div
                className={`flex items-center gap-3 px-4 cursor-pointer ${nested ? "py-2.5 transition-colors duration-100 hover:bg-[var(--surface-hover)]" : "py-4"}`}
                onClick={() => setExpanded((prev) => !prev)}
            >
                <div className={nested ? "mx-1 logo-tile h-8 w-8 rounded-lg" : "logo-tile"}>
                    {image && (
                        <Image src={image} alt={imageAlt || ""} width={40} height={40} className="h-full w-full object-cover" />
                    )}
                </div>
                <div className="flex-1 min-w-0">
                    <div className={`font-medium truncate${nested ? " text-sm" : ""}`}>{title}</div>
                    {/* An unnamed item is titled by its provider, which is no use saying twice. */}
                    {subtitle !== title && (
                        <div className={`${nested ? "text-xs" : "text-sm"} text-muted truncate`}>{subtitle || "—"}</div>
                    )}
                    {tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                            {tags.map((tag, index) =>
                                typeof tag === "string" ? (
                                    <span key={index} className="chip">{tag}</span>
                                ) : (
                                    <span key={index} className={`chip${tag.tone === "danger" ? " chip-danger" : ""}`}>{tag.label}</span>
                                )
                            )}
                        </div>
                    )}
                </div>
                {/* In a row the link is only an icon, before the stat so amounts line up from row to row. */}
                {link && nested && (
                    <a
                        href={linkHref(link)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="icon-btn shrink-0"
                        aria-label={`Open ${title}`}
                    >
                        <ArrowUpRightIcon size={14} />
                    </a>
                )}
                {stat?.value && (
                    <div className="key-stat">
                        <div className={nested ? "text-sm font-medium tabular-nums" : "key-stat-value"}>{stat.value}</div>
                        {stat.caption && <div className="key-stat-label">{stat.caption}</div>}
                        {typeof stat.progress === "number" && <ProgressBar share={stat.progress} className="mt-1.5" />}
                    </div>
                )}
                {link && !nested && (
                    <a
                        href={linkHref(link)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="link-btn"
                    >
                        Open
                        <ArrowUpRightIcon size={12} />
                    </a>
                )}
                {expanded && (
                    <div className="card-actions">
                        {action}
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onEdit();
                            }}
                            className="icon-btn shrink-0"
                            aria-label={`Edit ${title}`}
                        >
                            <PencilIcon size={15} />
                        </button>
                    </div>
                )}
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        setExpanded((prev) => !prev);
                    }}
                    className="icon-btn shrink-0"
                    aria-label="Toggle details"
                    aria-expanded={expanded}
                >
                    <span
                        className="block transition-transform duration-200"
                        style={{ transform: expanded ? "rotate(180deg)" : "none" }}
                    >
                        <ChevronDownIcon />
                    </span>
                </button>
            </div>

            <div className="expand" data-open={expanded}>
                <div inert={!expanded}>
                    <div className="mx-4 mb-4 pt-3 border-t border-[var(--border)]">
                        {stat?.value && (
                            <div className="key-stat-box">
                                {stat.lines && (
                                    <div className="key-stat-lines">
                                        {stat.lines.map((line, index) => (
                                            <div key={index} className="key-stat-line">
                                                <span>{line.label}</span>
                                                <span className="tabular-nums">{line.value}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                <div className="key-stat-row">
                                    <span className="text-sm font-medium">{stat.label}</span>
                                    <span className="text-lg font-semibold tabular-nums">{stat.value}</span>
                                </div>
                            </div>
                        )}
                        <div className="card-body">{children}</div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default InfoCard;

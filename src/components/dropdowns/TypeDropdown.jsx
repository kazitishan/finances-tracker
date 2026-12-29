"use client";

import { useEffect, useRef, useState } from "react";
import { inputClasses } from "@/lib/formUtils";
import { ChevronDownIcon, PlusIcon } from "@/components/ui/icons";

// The name to show for a type: what the user typed in when they picked "Other", otherwise the type itself.
export function typeLabel(type, otherType) {
    if (type === "Other") return otherType || "Other";
    return type || "";
}

// A dropdown of the different `types` of a thing. When the type picked is "Other", a text field
// below it asks what the type is; that's `otherValue`. With `searchable`, the list has a search box, and "Other" stays
// at the end of it whatever is searched, like LogoDropdown's.
function TypeDropdown({
    types, value, otherValue, onChange, onOtherChange, placeholder, otherPlaceholder, searchable = false, searchPlaceholder,
}) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState("");
    const containerRef = useRef(null);
    const searchInputRef = useRef(null);

    function closeDropdown() {
        setOpen(false);
        setSearch("");
    }

    useEffect(() => {
        function handleClickOutside(event) {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                closeDropdown();
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    useEffect(() => {
        if (open) searchInputRef.current?.focus();
    }, [open]);

    const query = search.trim();
    const listedTypes = searchable
        ? types.filter((type) => type !== "Other" && type.toLowerCase().includes(query.toLowerCase()))
        : types;
    // What's searched for is most likely the type being added, unless it's one of the listed ones.
    const searchName = types.some((type) => type.toLowerCase() === query.toLowerCase()) ? "" : query;

    function selectType(type) {
        onChange(type);
        closeDropdown();
    }

    function selectOther() {
        if (searchName) onOtherChange(searchName);
        selectType("Other");
    }

    return (
        <div className="flex flex-col gap-2">
            <div className="relative" ref={containerRef}>
                <button
                    type="button"
                    onClick={() => (open ? closeDropdown() : setOpen(true))}
                    className="field flex items-center justify-between gap-2 cursor-pointer text-left"
                >
                    <span className={value ? "" : "text-muted"}>{value || placeholder}</span>
                    <span className="shrink-0 text-muted"><ChevronDownIcon /></span>
                </button>

                {open && (
                    <div className="dropdown-panel">
                        {searchable && (
                            <div className="p-2 border-b border-[var(--border)]">
                                <input
                                    ref={searchInputRef}
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder={searchPlaceholder}
                                    className="field py-1.5"
                                />
                            </div>
                        )}
                        <ul className="max-h-56 overflow-y-auto">
                            {listedTypes.map((type) => (
                                <li key={type}>
                                    <button
                                        type="button"
                                        onClick={() => selectType(type)}
                                        className="dropdown-item"
                                    >
                                        {type}
                                    </button>
                                </li>
                            ))}
                            {searchable && (
                                <li className={listedTypes.length > 0 ? "border-t border-[var(--border)]" : ""}>
                                    <button type="button" onClick={selectOther} className="dropdown-item">
                                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-dashed border-[var(--border-strong)] text-muted">
                                            <PlusIcon size={12} />
                                        </span>
                                        <span className="min-w-0 truncate">
                                            Other
                                            {searchName && <span className="text-muted"> · &ldquo;{searchName}&rdquo;</span>}
                                        </span>
                                    </button>
                                </li>
                            )}
                        </ul>
                    </div>
                )}
            </div>

            {value === "Other" && (
                <input
                    type="text"
                    className={inputClasses}
                    placeholder={otherPlaceholder}
                    value={otherValue}
                    onChange={(e) => onOtherChange(e.target.value)}
                />
            )}
        </div>
    );
}

export default TypeDropdown;

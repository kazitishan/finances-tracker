"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { GearIcon, KeyIcon, LogOutIcon, UserIcon } from "@/components/ui/icons";
import { useProfile } from "@/components/ProfileProvider";
import { useToast } from "@/components/ToastProvider";

const themes = [
    { value: "system", label: "System" },
    { value: "light", label: "Light" },
    { value: "dark", label: "Dark" },
];

// The layout's inline script applies the saved theme on load; this keeps it in sync after a change.
function readTheme() {
    try {
        const theme = localStorage.getItem("theme");
        return theme === "light" || theme === "dark" ? theme : "system";
    } catch {
        return "system";
    }
}

function applyTheme(theme) {
    try {
        if (theme === "system") localStorage.removeItem("theme");
        else localStorage.setItem("theme", theme);
    } catch {}
    if (theme === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", theme);
}

function SettingsMenu() {
    const [open, setOpen] = useState(false);
    const [theme, setTheme] = useState(() => (typeof window === "undefined" ? "system" : readTheme()));
    const containerRef = useRef(null);
    const showToast = useToast();
    const { profile, signOut } = useProfile();

    useEffect(() => {
        function handleClickOutside(event) {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setOpen(false);
            }
        }
        function handleKeyDown(event) {
            if (event.key === "Escape") setOpen(false);
        }
        document.addEventListener("mousedown", handleClickOutside);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, []);

    function chooseTheme(value) {
        setTheme(value);
        applyTheme(value);
    }

    async function handleSignOut() {
        setOpen(false);
        try {
            await signOut();
        } catch {
            showToast("Couldn't log out");
        }
    }

    return (
        <div className="relative shrink-0" ref={containerRef}>
            <button
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                className="icon-btn p-2"
                aria-label="Settings"
                aria-haspopup="menu"
                aria-expanded={open}
            >
                <GearIcon size={18} />
            </button>

            {open && (
                <div className="dropdown-panel right-0 w-56" role="menu">
                    {/* Signed out, only the theme applies: everything else belongs to a profile. */}
                    {profile && (
                        <>
                            <div className="truncate px-3 py-2 text-xs text-muted">
                                Signed in as <span className="font-medium text-foreground">{profile.name || "Unnamed profile"}</span>
                            </div>
                            <Link href="/profile" role="menuitem" onClick={() => setOpen(false)} className="dropdown-item">
                                <UserIcon size={15} />
                                Profile
                            </Link>
                            <Link href="/passwords" role="menuitem" onClick={() => setOpen(false)} className="dropdown-item">
                                <KeyIcon size={15} />
                                Password Manager
                            </Link>
                            <button type="button" role="menuitem" onClick={handleSignOut} className="dropdown-item">
                                <LogOutIcon size={15} />
                                Log Out
                            </button>
                        </>
                    )}

                    <div className={`${profile ? "border-t border-[var(--border)] " : ""}px-3 py-2.5`}>
                        <div className="field-label mb-1.5">Theme</div>
                        <div className="flex rounded-lg bg-[var(--surface-hover)] p-0.5" role="radiogroup" aria-label="Theme">
                            {themes.map((option) => (
                                <button
                                    key={option.value}
                                    type="button"
                                    role="radio"
                                    aria-checked={theme === option.value}
                                    onClick={() => chooseTheme(option.value)}
                                    className={`flex-1 rounded-md px-2 py-1 text-xs font-medium cursor-pointer transition-colors duration-150 ${
                                        theme === option.value
                                            ? "bg-[var(--surface)] text-foreground shadow-sm"
                                            : "text-muted hover:text-foreground"
                                    }`}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default SettingsMenu;

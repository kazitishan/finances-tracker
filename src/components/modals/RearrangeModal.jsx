"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Modal from "@/components/ui/Modal";
import { useToast } from "@/components/ToastProvider";
import { GripIcon, TrashIcon } from "@/components/ui/icons";

// Space between rows, matching the list's gap-2.
const ROW_GAP = 8;
// Dragging within this many pixels of the top or bottom of the scroll area scrolls it, by up to SCROLL_SPEED a frame.
const SCROLL_EDGE = 48;
const SCROLL_SPEED = 12;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

function moveItem(items, from, to) {
    const next = [...items];
    next.splice(to, 0, ...next.splice(from, 1));
    return next;
}

function scrollParent(element) {
    let parent = element.parentElement;
    while (parent && !/auto|scroll/.test(getComputedStyle(parent).overflowY)) parent = parent.parentElement;
    return parent;
}

// Drag a row to move it, or focus its grip and press the up and down arrow keys.
function RearrangeModal({ isOpen, onClose, items, getLabel, onReorder, onDelete }) {
    const [order, setOrder] = useState(items);
    // The drag in progress: { from, to } positions, the row's `offset` in pixels, and the `pitch` from row to row.
    const [drag, setDrag] = useState(null);
    const stopDragRef = useRef(null);
    const showToast = useToast();

    useEffect(() => () => stopDragRef.current?.(), []);

    if (!isOpen) return null;

    // Rows are all one height, so a drag is just how many rows it has covered. The order only changes on release;
    // until then the rows are shifted with transforms.
    function handlePointerDown(event, from) {
        if (event.button !== 0 || order.length < 2 || stopDragRef.current || event.target.closest("[data-no-drag]")) return;
        const row = event.currentTarget;
        const list = row.parentElement;
        const scroller = scrollParent(list);
        const pitch = row.offsetHeight + ROW_GAP;
        const grabbedAt = event.clientY - list.getBoundingClientRect().top;
        let pointerY = event.clientY;
        let to = from;
        let frame;

        // Runs every frame, so the row stays under the pointer while the list scrolls too.
        function update() {
            cancelAnimationFrame(frame); // handleUp also calls this, with a frame still waiting
            if (scroller && pointerY !== event.clientY) {
                const { top, bottom } = scroller.getBoundingClientRect();
                const past = Math.min(0, pointerY - top - SCROLL_EDGE) + Math.max(0, pointerY - bottom + SCROLL_EDGE);
                scroller.scrollTop += clamp(past / SCROLL_EDGE, -1, 1) * SCROLL_SPEED;
            }
            const moved = pointerY - list.getBoundingClientRect().top - grabbedAt;
            const offset = clamp(moved, -from * pitch, (order.length - 1 - from) * pitch);
            to = from + Math.round(offset / pitch);
            setDrag((prev) => (prev?.offset === offset ? prev : { from, to, offset, pitch }));
            frame = requestAnimationFrame(update);
        }

        function handleMove(moveEvent) {
            pointerY = moveEvent.clientY;
        }

        function stop() {
            cancelAnimationFrame(frame);
            window.removeEventListener("pointermove", handleMove);
            window.removeEventListener("pointerup", handleUp);
            window.removeEventListener("pointercancel", handleCancel);
            stopDragRef.current = null;
        }

        function handleUp(upEvent) {
            pointerY = upEvent.clientY;
            update();
            stop();
            setDrag(null);
            setOrder((prev) => moveItem(prev, from, to));
            // Letting go over the backdrop counts as a click on it, which would close the modal.
            const ignoreClick = (clickEvent) => clickEvent.stopPropagation();
            window.addEventListener("click", ignoreClick, true);
            setTimeout(() => window.removeEventListener("click", ignoreClick, true));
        }

        function handleCancel() {
            stop();
            setDrag(null);
        }

        window.addEventListener("pointermove", handleMove);
        window.addEventListener("pointerup", handleUp);
        window.addEventListener("pointercancel", handleCancel);
        stopDragRef.current = stop;
        update();
    }

    function handleGripKeyDown(event, index) {
        const to = index + ({ ArrowUp: -1, ArrowDown: 1 }[event.key] ?? 0);
        if (to === index) return;
        event.preventDefault();
        if (drag || to < 0 || to >= order.length) return;
        const grip = event.currentTarget;
        flushSync(() => setOrder((prev) => moveItem(prev, index, to)));
        grip.focus(); // moving the row can drop focus
    }

    // The dragged row follows the pointer, and the rows it has passed close up behind it.
    function rowStyle(index) {
        if (!drag) return undefined;
        if (index === drag.from) return { transform: `translateY(${drag.offset}px)`, boxShadow: "var(--shadow-lg)" };
        let shift = 0;
        if (index > drag.from && index <= drag.to) shift = -drag.pitch;
        if (index < drag.from && index >= drag.to) shift = drag.pitch;
        return { transform: `translateY(${shift}px)`, transition: "transform 150ms" };
    }

    async function handleDelete(id) {
        if (!window.confirm("Delete this item? This cannot be undone.")) return;
        try {
            await onDelete(id);
            setOrder((prev) => prev.filter((item) => item.id !== id));
            showToast("Deleted");
        } catch {
            showToast("Couldn't delete");
        }
    }

    async function handleDone() {
        await onReorder(order.map((item) => item.id));
        onClose();
    }

    return (
        <Modal title="Rearrange" onClose={onClose}>
            {order.length === 0 && (
                <p className="text-muted text-sm">Nothing to rearrange yet.</p>
            )}

            <ul className="flex flex-col gap-2">
                {order.map((item, index) => (
                    <li
                        key={item.id}
                        onPointerDown={(e) => handlePointerDown(e, index)}
                        style={rowStyle(index)}
                        className={`flex select-none items-center gap-2 rounded-xl border bg-[var(--surface)] py-1.5 pl-1.5 pr-1.5 ${
                            drag?.from === index
                                ? "relative z-10 cursor-grabbing border-[var(--accent)]"
                                : `border-[var(--border)] hover:border-[var(--border-strong)] ${drag ? "cursor-grabbing" : "cursor-grab"}`
                        }`}
                    >
                        <button
                            type="button"
                            onKeyDown={(e) => handleGripKeyDown(e, index)}
                            className="icon-btn !cursor-[inherit]"
                            aria-label={`Move ${getLabel(item)}, position ${index + 1} of ${order.length}. Drag, or use the up and down arrow keys`}
                        >
                            <GripIcon size={15} />
                        </button>
                        <span className="flex-1 truncate text-sm font-medium">{getLabel(item)}</span>
                        <button
                            type="button"
                            data-no-drag
                            onClick={() => handleDelete(item.id)}
                            className="icon-btn hover:!text-[var(--danger)] hover:!bg-[var(--danger-soft)]"
                            aria-label="Delete"
                        >
                            <TrashIcon size={15} />
                        </button>
                    </li>
                ))}
            </ul>

            <button type="button" onClick={handleDone} className="btn btn-primary mt-5 w-full py-2.5">
                Done
            </button>
        </Modal>
    );
}

export default RearrangeModal;

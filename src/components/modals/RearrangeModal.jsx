"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Modal from "@/components/ui/Modal";
import { useToast } from "@/components/ToastProvider";
import { ChevronDownIcon, GripIcon, TrashIcon } from "@/components/ui/icons";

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

// Where the row at `from` lands once it's dragged by `offset`: past every row whose middle its leading edge has crossed.
// `rows` are the rows' { top, height } before the drag.
function landingIndex(rows, from, offset) {
    const middle = ({ top, height }) => top + height / 2;
    const top = rows[from].top + offset;
    const bottom = top + rows[from].height;
    let to = from;
    while (to < rows.length - 1 && offset > 0 && bottom > middle(rows[to + 1])) to++;
    while (to > 0 && offset < 0 && top < middle(rows[to - 1])) to--;
    return to;
}

// A list whose rows can be dragged into a new order, or moved by focusing their grip and pressing the up and down arrow
// keys. `onMove(from, to)` changes the order. `renderRow(item)` is what goes beside the grip, and `renderBelow(item)`
// (optional) goes under both, such as another SortableList: dragging in there leaves this list alone. Anything
// marked data-no-drag can't start a drag.
function SortableList({ items, getLabel, onMove, renderRow, renderBelow }) {
    // The drag in progress: { from, to } positions, the row's `offset` in pixels, and the `space` it takes up.
    const [drag, setDrag] = useState(null);
    const stopDragRef = useRef(null);

    useEffect(() => () => stopDragRef.current?.(), []);

    // The order only changes on release; until then the rows are shifted with transforms.
    function handlePointerDown(event, from) {
        event.stopPropagation();
        if (event.button !== 0 || items.length < 2 || stopDragRef.current || event.target.closest("[data-no-drag]")) return;
        const list = event.currentTarget.parentElement;
        const scroller = scrollParent(list);
        const rows = [...list.children].map((row) => ({ top: row.offsetTop, height: row.offsetHeight }));
        const row = rows[from];
        const last = rows.at(-1);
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
            const offset = clamp(moved, rows[0].top - row.top, last.top + last.height - row.top - row.height);
            to = landingIndex(rows, from, offset);
            setDrag((prev) => (prev?.offset === offset ? prev : { from, to, offset, space: row.height + ROW_GAP }));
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
            onMove(from, to);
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
        if (drag || to < 0 || to >= items.length) return;
        const grip = event.currentTarget;
        flushSync(() => onMove(index, to));
        grip.focus(); // moving the row can drop focus
    }

    // The dragged row follows the pointer, and the rows it has passed close up behind it.
    function rowStyle(index) {
        if (!drag) return undefined;
        if (index === drag.from) return { transform: `translateY(${drag.offset}px)`, boxShadow: "var(--shadow-lg)" };
        let shift = 0;
        if (index > drag.from && index <= drag.to) shift = -drag.space;
        if (index < drag.from && index >= drag.to) shift = drag.space;
        return { transform: `translateY(${shift}px)`, transition: "transform 150ms" };
    }

    return (
        <ul className="relative flex flex-col gap-2">
            {items.map((item, index) => (
                <li
                    key={item.id}
                    onPointerDown={(e) => handlePointerDown(e, index)}
                    style={rowStyle(index)}
                    className={`select-none rounded-xl border bg-[var(--surface)] p-1.5 ${
                        drag?.from === index
                            ? "relative z-10 cursor-grabbing border-[var(--accent)]"
                            : `border-[var(--border)] hover:border-[var(--border-strong)] ${drag ? "cursor-grabbing" : "cursor-grab"}`
                    }`}
                >
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onKeyDown={(e) => handleGripKeyDown(e, index)}
                            className="icon-btn !cursor-[inherit]"
                            aria-label={`Move ${getLabel(item)}, position ${index + 1} of ${items.length}. Drag, or use the up and down arrow keys`}
                        >
                            <GripIcon size={15} />
                        </button>
                        {renderRow(item)}
                    </div>
                    {renderBelow?.(item)}
                </li>
            ))}
        </ul>
    );
}

// Puts `items` in a new order. An item with `children` (a loan group) moves as one row, which opens to rearrange
// the children among themselves. `onReorder` gets every id in order, with each parent's id replaced by its
// children's. `onDelete` is only offered for items without children.
function RearrangeModal({ isOpen, onClose, items, getLabel, onReorder, onDelete }) {
    const [order, setOrder] = useState(items);
    const [openIds, setOpenIds] = useState([]);
    const showToast = useToast();

    if (!isOpen) return null;

    function toggleOpen(id) {
        setOpenIds((prev) => (prev.includes(id) ? prev.filter((openId) => openId !== id) : [...prev, id]));
    }

    function moveChild(parentId, from, to) {
        setOrder((prev) => prev.map((item) => (item.id === parentId ? { ...item, children: moveItem(item.children, from, to) } : item)));
    }

    async function handleDelete(id) {
        if (!window.confirm("Delete this item? This cannot be undone.")) return;
        try {
            await onDelete(id);
            // A parent goes with its last child, since there's nothing left to order.
            setOrder((prev) => prev
                .filter((item) => item.id !== id)
                .map((item) => (item.children ? { ...item, children: item.children.filter((child) => child.id !== id) } : item))
                .filter((item) => item.children?.length !== 0));
            showToast("Deleted");
        } catch {
            showToast("Couldn't delete");
        }
    }

    async function handleDone() {
        await onReorder(order.flatMap((item) => item.children ?? [item]).map((item) => item.id));
        onClose();
    }

    function renderRow(item) {
        return (
            <>
                <span className="flex-1 truncate text-sm font-medium">{getLabel(item)}</span>
                {item.children ? (
                    <button
                        type="button"
                        data-no-drag
                        onClick={() => toggleOpen(item.id)}
                        className="icon-btn gap-1.5 text-xs"
                        aria-expanded={openIds.includes(item.id)}
                        aria-label={`Rearrange inside ${getLabel(item)}`}
                    >
                        {item.children.length} {item.children.length === 1 ? "item" : "items"}
                        <span className={`transition-transform ${openIds.includes(item.id) ? "rotate-180" : ""}`}>
                            <ChevronDownIcon size={15} />
                        </span>
                    </button>
                ) : (
                    <button
                        type="button"
                        data-no-drag
                        onClick={() => handleDelete(item.id)}
                        className="icon-btn hover:!text-[var(--danger)] hover:!bg-[var(--danger-soft)]"
                        aria-label="Delete"
                    >
                        <TrashIcon size={15} />
                    </button>
                )}
            </>
        );
    }

    function renderChildren(item) {
        if (!item.children || !openIds.includes(item.id)) return null;
        return (
            <div className="mt-1.5 pl-7">
                <SortableList
                    items={item.children}
                    getLabel={getLabel}
                    onMove={(from, to) => moveChild(item.id, from, to)}
                    renderRow={renderRow}
                />
            </div>
        );
    }

    return (
        <Modal title="Rearrange" onClose={onClose}>
            {order.length === 0 && (
                <p className="text-muted text-sm">Nothing to rearrange yet.</p>
            )}

            <SortableList
                items={order}
                getLabel={getLabel}
                onMove={(from, to) => setOrder((prev) => moveItem(prev, from, to))}
                renderRow={renderRow}
                renderBelow={renderChildren}
            />

            <button type="button" onClick={handleDone} className="btn btn-primary mt-5 w-full py-2.5">
                Done
            </button>
        </Modal>
    );
}

export default RearrangeModal;

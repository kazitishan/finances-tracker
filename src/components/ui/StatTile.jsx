const TONE_CLASSES = { danger: "text-[var(--danger)]", positive: "text-[var(--accent)]" };

// One labeled figure in a row of them. It's filled for use inside a card; `outlined` is for one straight on the page.
function StatTile({ label, value, tone, outlined = false }) {
    return (
        <div className={`min-w-0 rounded-xl px-3 py-2.5 ${outlined ? "border border-[var(--border)] bg-surface" : "bg-[var(--surface-hover)]"}`}>
            <div className="text-xs text-muted">{label}</div>
            <div className={`mt-0.5 truncate text-lg font-semibold tabular-nums ${TONE_CLASSES[tone] ?? ""}`}>{value}</div>
        </div>
    );
}

export default StatTile;

// A thin bar filled to `share` (0 to 1, clamped). It's only a picture of a figure written beside it, so screen readers skip it.
function ProgressBar({ share, tone, className = "" }) {
    const filled = Math.min(1, Math.max(0, share));
    return (
        <div className={`progress ${className}`} aria-hidden="true">
            <div style={{ width: `${filled * 100}%`, background: tone === "danger" ? "var(--danger)" : undefined }} />
        </div>
    );
}

export default ProgressBar;

import { PauseIcon, PlayIcon } from "@/components/ui/icons";

// Pauses an item (a subscription or an income stream), or resumes it. It's one button either way, so it keeps keyboard
// focus when it's used. It sits in a header that toggles on click, so its own clicks don't reach it.
function PauseButton({ name, paused, onToggle }) {
    return (
        <div className="group relative shrink-0">
            <button
                type="button"
                onClick={(e) => {
                    e.stopPropagation();
                    onToggle();
                }}
                className={paused ? "link-btn card-action cursor-pointer" : "icon-btn"}
                aria-label={`${paused ? "Resume" : "Pause"} ${name}`}
            >
                {paused ? <PlayIcon size={12} /> : <PauseIcon size={15} />}
                {paused && "Resume"}
            </button>
            {!paused && <span className="tooltip" aria-hidden="true">Pause</span>}
        </div>
    );
}

export default PauseButton;

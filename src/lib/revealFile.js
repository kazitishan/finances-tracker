import { spawn } from "child_process";
import path from "path";

// The command that shows `file` in its folder. macOS and Windows also select it; elsewhere just the folder opens.
function revealCommand(file) {
    if (process.platform === "darwin") return ["open", ["-R", file]];
    // Explorer needs the quotes around the path alone, which Node's own quoting wouldn't do.
    if (process.platform === "win32") return ["explorer.exe", [`/select,"${file}"`], { windowsVerbatimArguments: true }];
    return ["xdg-open", [path.dirname(file)]];
}

// Opens the computer's file manager at `file`. Rejects if it can't be started. How it exits isn't checked, since
// Explorer reports failure even when it works.
export function revealFile(file) {
    const [command, args, options] = revealCommand(file);
    return new Promise((resolve, reject) => {
        // The comment keeps the build from tracing the whole project because the command isn't a fixed string.
        const child = spawn(/* turbopackIgnore: true */ command, args, { ...options, stdio: "ignore", detached: true });
        child.once("error", reject);
        child.once("spawn", () => {
            child.unref();
            resolve();
        });
    });
}

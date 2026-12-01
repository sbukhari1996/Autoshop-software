import React from "react";

// Escape closes only the top-most open dialog (nested dialogs stack).
const open: symbol[] = [];

export function useEscapeKey(onClose: () => void) {
  const latest = React.useRef(onClose);
  latest.current = onClose;
  React.useEffect(() => {
    const token = Symbol();
    open.push(token);
    const handle = (event: KeyboardEvent) => {
      if (event.key === "Escape" && open[open.length - 1] === token) latest.current();
    };
    window.addEventListener("keydown", handle);
    return () => {
      window.removeEventListener("keydown", handle);
      open.splice(open.indexOf(token), 1);
    };
  }, []);
}

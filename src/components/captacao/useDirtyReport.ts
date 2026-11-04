import { useEffect } from "react";

/** Informa ao pai (wizard) quando o editor tem alterações não salvas; ao desmontar, volta a "limpo". */
export function useDirtyReport(dirty: boolean, onDirtyChange?: (dirty: boolean) => void) {
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);
}

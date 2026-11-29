import {
  Excalidraw,
} from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import "@excalidraw/excalidraw/index.css";

type MathBoardProps = {
  onReady: (api: ExcalidrawImperativeAPI) => void;
  onChange: (elements: readonly ExcalidrawElement[]) => void;
};

function MathBoard({ onReady, onChange }: MathBoardProps) {
  return (
    <div className="math-board-editor">
      <Excalidraw
        excalidrawAPI={onReady}
        onChange={(elements) => onChange(elements)}
      />
    </div>
  );
}

export default MathBoard;

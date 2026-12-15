// "Choose a file or drop it here".
import { useState } from "react";

export default function DocDropZone({ onPick }) {
  const [over, setOver] = useState(false);
  return (
    <label
      className={"udrop" + (over ? " over" : "")}
      id="uDrop"
      onDragEnter={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onPick(e.dataTransfer.files[0]);
      }}
    >
      <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 16V4M6 9l6-6 6 6M5 20h14" />
      </svg>
      <span>
        <b>Choose a file</b> or drop it here
      </span>
      <small>PDF, or a photo (JPG/PNG) of a Patta · up to 15 MB</small>
      <input
        type="file"
        id="uFile"
        accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*"
        onChange={(e) => onPick(e.target.files[0])}
      />
    </label>
  );
}

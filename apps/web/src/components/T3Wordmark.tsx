import type { SVGProps } from "react";

/** The Homebrewt "Hb." mark. Keeps T3's component name so upstream call sites merge cleanly. */
export function T3Wordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="0 -2 107 52" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M2 0h10a2 2 0 0 1 2 2v17h16V2a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v46a2 2 0 0 1-2 2H32a2 2 0 0 1-2-2V29H14v19a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2ZM52-2h10a2 2 0 0 1 2 2v48a2 2 0 0 1-2 2H52a2 2 0 0 1-2-2V0a2 2 0 0 1 2-2ZM74 14a18 18 0 1 1 0 36a18 18 0 1 1 0-36ZM74 24a8 8 0 1 0 0 16a8 8 0 1 0 0-16ZM100 36a7 7 0 1 1 0 14a7 7 0 1 1 0-14Z"
        fill="currentColor"
      />
    </svg>
  );
}

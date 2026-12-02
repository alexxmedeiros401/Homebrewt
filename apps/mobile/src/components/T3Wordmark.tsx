import type { ColorValue } from "react-native";
import Svg, { Path } from "react-native-svg";
import { withUniwind } from "uniwind";

const ThemedPath = withUniwind(Path);

export function T3Wordmark(props: {
  readonly height: number;
  readonly color?: ColorValue;
  readonly colorClassName?: string;
}) {
  const aspectRatio = 107 / 52;
  return (
    <Svg
      // oxlint-disable-next-line t3code/no-untranslated-copy -- product name
      accessibilityLabel="Homebrewt"
      height={props.height}
      width={props.height * aspectRatio}
      viewBox="0 -2 107 52"
    >
      <ThemedPath
        d="M2 0h10a2 2 0 0 1 2 2v17h16V2a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v46a2 2 0 0 1-2 2H32a2 2 0 0 1-2-2V29H14v19a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2ZM52-2h10a2 2 0 0 1 2 2v48a2 2 0 0 1-2 2H52a2 2 0 0 1-2-2V0a2 2 0 0 1 2-2ZM74 14a18 18 0 1 1 0 36a18 18 0 1 1 0-36ZM74 24a8 8 0 1 0 0 16a8 8 0 1 0 0-16ZM100 36a7 7 0 1 1 0 14a7 7 0 1 1 0-14Z"
        color={props.color}
        colorClassName={props.colorClassName}
        fill="currentColor"
      />
    </Svg>
  );
}

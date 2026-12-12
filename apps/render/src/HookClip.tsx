import { LyricSlideshow } from "./formats/LyricSlideshow";
import { MemeText } from "./formats/MemeText";
import { Pov } from "./formats/Pov";
import { ReactionSplit } from "./formats/ReactionSplit";
import type { RenderProps } from "./types";

export const HookClip: React.FC<RenderProps> = (props) => {
  switch (props.format) {
    case "lyric_slideshow":
      return <LyricSlideshow {...props} />;
    case "meme_text":
      return <MemeText {...props} />;
    case "reaction_split":
      return <ReactionSplit {...props} />;
    case "pov":
    default:
      return <Pov {...props} />;
  }
};

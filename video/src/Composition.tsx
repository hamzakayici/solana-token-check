import { Composition, Folder, Sequence, interpolate, staticFile } from "remotion";
import { Audio } from "@remotion/media";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { CH, Demo, Hook, How, Intro, Outro, Problem } from "./scenes";

const SCENES = [
  { id: "Hook", c: Hook, d: 180 },
  { id: "Problem", c: Problem, d: 330 },
  { id: "Intro", c: Intro, d: 240 },
  { id: "Demo", c: Demo, d: CH.end },
  { id: "How", c: How, d: 510 },
  { id: "Outro", c: Outro, d: 240 },
];
const T = 15;
const TOTAL = SCENES.reduce((s, x) => s + x.d, 0) - T * (SCENES.length - 1);

// Absolute start frame of each scene in the final video (scenes overlap by T during fades).
const START: Record<string, number> = {};
SCENES.reduce((at, s) => {
  START[s.id] = at;
  return at + s.d - T;
}, 0);

// Voiceover clips (public/vo/N.mp3), placed relative to their scene.
const VO: { file: string; at: number }[] = [
  { file: "1", at: START.Hook + 15 },
  { file: "2", at: START.Problem + 20 },
  { file: "3", at: START.Intro + 15 },
  { file: "4", at: START.Demo + CH.check + 30 },
  { file: "5", at: START.Demo + CH.scan + 20 },
  { file: "6", at: START.Demo + CH.watch + 15 },
  { file: "7", at: START.How + 15 },
  { file: "8", at: START.Outro + 20 },
];

export const DemoVideo: React.FC<{ withAudio: boolean }> = ({ withAudio }) => (
  <>
    <TransitionSeries>
      {SCENES.flatMap((s, i) => [
        ...(i > 0 ? [<TransitionSeries.Transition key={`t${i}`} presentation={fade()} timing={linearTiming({ durationInFrames: T })} />] : []),
        <TransitionSeries.Sequence key={s.id} name={s.id} durationInFrames={s.d}>
          <s.c />
        </TransitionSeries.Sequence>,
      ])}
    </TransitionSeries>
    {withAudio ? (
      <>
        <Audio
          src={staticFile("music.mp3")}
          volume={(f) =>
            interpolate(f, [0, 30, TOTAL - 60, TOTAL], [0, 0.14, 0.14, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
          }
        />
        {VO.map((v) => (
          <Sequence key={v.file} from={v.at} name={`VO ${v.file}`}>
            <Audio src={staticFile(`vo/${v.file}.mp3`)} volume={1} />
          </Sequence>
        ))}
      </>
    ) : null}
  </>
);

export const MyComposition = () => (
  <>
    <Folder name="Scenes">
      {SCENES.map((s) => (
        <Composition key={s.id} id={s.id} component={s.c} durationInFrames={s.d} fps={30} width={1920} height={1080} />
      ))}
    </Folder>
    <Composition id="DemoVideo" component={DemoVideo} defaultProps={{ withAudio: true }} durationInFrames={TOTAL} fps={30} width={1920} height={1080} />
    <Composition id="DemoVideoSilent" component={DemoVideo} defaultProps={{ withAudio: false }} durationInFrames={TOTAL} fps={30} width={1920} height={1080} />
  </>
);

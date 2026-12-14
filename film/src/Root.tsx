import { Composition } from 'remotion'
import { FUNK_FRAMES, Funk } from './Funk'

export const Root = () => <Composition id="Film" component={Funk} durationInFrames={FUNK_FRAMES} fps={30} width={1920} height={1080} />

// Compile-time only: each stand-in must offer what the module it replaces offers, with
// types that fit, so the server code can be handed either one. Nothing here runs, and
// nothing imports this file; `npm run typecheck` reads it.
import type * as RealClaude from '../server/ai/claude';
import type * as RealEnv from '../server/env';
import type * as RealArt from '../server/media/art';
import type * as RealImages from '../server/media/images';
import type * as RealOpenAi from '../server/media/openai';
import type * as RealPush from '../server/push';
import type * as RealStorage from '../server/storage';
import type * as RealTransport from '../src/transport';
import type * as StandArt from './art';
import type * as StandClaude from './claude';
import type * as StandEnv from './env';
import type * as StandImages from './images';
import type * as StandOpenAi from './openai';
import type * as StandPush from './push';
import type * as StandStorage from './storage';
import type * as StandTransport from './transport';

type Fits<Stand extends Real, Real> = Stand;

export type StandIns = [
  Fits<typeof StandEnv, typeof RealEnv>,
  Fits<typeof StandStorage, typeof RealStorage>,
  Fits<typeof StandPush, typeof RealPush>,
  Fits<typeof StandOpenAi, typeof RealOpenAi>,
  Fits<typeof StandArt, typeof RealArt>,
  Fits<typeof StandImages, typeof RealImages>,
  // Only what the rest of the server asks of the Claude module.
  Fits<typeof StandClaude, Pick<typeof RealClaude, 'connectClaude'>>,
  Fits<typeof StandTransport, typeof RealTransport>,
];

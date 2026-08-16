# Avatar Assistant: Selectable Looks + Full Voice Capabilities

Turn the floating mic bubble into a character-driven assistant panel: a photoreal
avatar that speaks with visible mouth motion, plus a gallery of selectable
"Looks" where each Look carries its own portrait, voice, and personality.

## Note on the uploaded image

I'm not using the attached image as a Look. It's a sexualized swimwear portrait,
which doesn't fit an assistant persona inside a personal-finance and scheduling
app, and it isn't a usable avatar crop (full body, no head framing). Instead I'll
generate six original photoreal studio headshots — shoulders-up, neutral
backdrops, business-casual — sized and framed correctly for avatar animation.

## The six Looks

Each Look = portrait set + ElevenLabs voice + personality override.

| Look | Persona | Voice | Tone |
|---|---|---|---|
| Ava | Executive assistant | Sarah | Brisk, efficient, leads with the number |
| Marcus | Operations manager | Eric | Direct, no filler, confirms before acting |
| Elena | Calm planner | Matilda | Warm, unhurried, reframes overwhelm |
| Theo | Financial analyst | George | Precise, quotes figures and deadlines |
| Nia | Energetic coach | Jessica | Upbeat, momentum-focused, celebrates wins |
| Sound only | No avatar | Current default | Existing behavior, audio-reactive orb |

Picking a Look changes the portrait, the agent's voice, and its speaking style.
Choice persists to your profile so it follows you across devices.

## Mouth motion

Real lip-sync needs per-phoneme frames, which a single still photo can't do. So
each Look is generated as three mouth states of the same face — closed, partly
open, wide — and the avatar cross-dissolves between them in real time from the
agent's live output-audio frequency data. Result reads as talking, not as a
static photo with a pulsing ring. Layered on top: idle breathing drift, a blink
loop, and a listening state where the avatar leans in while you speak.

## Full ElevenLabs capability pass

The chat panel gains everything the SDK exposes that we aren't using yet:

- Voice + personality overrides per Look (via conversation overrides)
- Volume slider and mute that actually drive agent output volume
- Live input/output level meters, so you can see it hearing you
- Voice-activity indicator so barge-in is visible, not guessed
- Thumbs up/down feedback on the conversation
- Contextual updates: the panel silently tells the agent which page you're on
  and what's on screen, so "mark this paid" works without you naming the item
- Text mode parity — typing works with the same avatar and tools
- Reconnect-on-drop with a clear banner instead of a silent dead session

## Panel redesign

Replaces the current transcript-only sheet: avatar stage on top, transcript
below, tool activity as compact inline chips, and a Looks strip you can open to
switch character mid-conversation (reconnects with the new voice). Mobile-first —
full-height sheet on phones, floating card on desktop.

## Technical notes

- 18 portraits generated at premium quality (6 Looks x 3 mouth states), stored as
  CDN asset pointers rather than committed binaries.
- New `src/components/avatar/` module: `avatar-stage.tsx` (canvas/layered img
  crossfade driven by `getOutputByteFrequencyData`), `looks.ts` (registry of
  Look -> voice id, prompt override, portrait set), `looks-picker.tsx`.
- `ai-bubble.tsx` refactored: conversation config gains `overrides.tts.voiceId`
  and `overrides.agent.prompt`, plus `setVolume`, `sendFeedback`,
  `sendContextualUpdate`, `onVadScore`, and the volume-data getters.
- Selected Look stored in the existing `profiles.sidebar_layout`-style JSON
  settings path (no migration needed) with localStorage as the fast path.
- Voice and prompt overrides must be enabled for the agent in the ElevenLabs
  dashboard; if the agent rejects an override I'll fall back to the default voice
  and surface a one-time notice rather than failing the session.
- All existing voice tools, vault gating, session tokens, and the outbound-call
  confirmation flow stay exactly as they are.

# Camera music visualisers: shareable prompts

Two prompts. Paste either one into Claude (or another coding assistant) to build the piece as a single HTML page.

---

## 1. Slat: music pushes and pulls your camera image

> Build a single self-contained HTML page (vanilla JS, WebGL for the image, Canvas 2D for the HUD, Web Audio for analysis, no build step) that turns live music into a visual laid on top of the user's front camera.
>
> **Look**
> - The camera image (mirrored, cover-cropped) sits in an inset frame on a flat warm-grey background (#8d9093), with thin white corner brackets around it. It's desaturated about 40%, with lifted blacks and fine animated film grain.
> - The image is cut into thin horizontal slats, like window blinds: roughly 85 strips over the frame height, separated by darker gap lines. The gaps widen as the music gets louder.
> - Each slat can shift sideways as a whole. Shifted slats overhang the frame into the grey margin, leaving ragged, stepped edges. That's the core effect.
> - HUD in a pixel/terminal font (VT323), white lines, two coloured handle tags: **h1** blue (#6c74ff) and **h2** violet (#a77bff).
>   - Two rulers across the top: **displacement** from −5 to 5 and **magnitude** from 0 to 1, each with 11 ticks. The h1/h2 tags slide along them to show live values.
>   - h1 reticle: a vertical crosshair line through the frame, two full-width horizontal guide lines, a circle whose radius equals h1's reach, and an h1 tag with readouts ("displacement: 1.88", "magnitude: 0.37").
>   - h2: a smaller dashed circle with a short readout.
>   - Bottom status line: mic/demo, a text level meter `[|||||.......]`, estimated BPM, signal/quiet.
>
> **How sound moves the image**
> - Two handles, h1 and h2, each have a vertical position, a **displacement** (signed horizontal shift, −5…5, where 1 unit = 3% of frame width) and a **magnitude** (vertical reach, 0…1).
> - A slat's shift = sum over handles of `displacement × gaussian(distance from the slat's centre to the handle's y, sigma = magnitude × 35% of frame height)`. Add a little random per-slat jitter driven by the high band.
> - Displacement runs on a spring: `vel += (−k·disp − c·vel)·dt`, with h1 k=70 c=7 and h2 k=140 c=9.
>   - **Kicks** (sub-150 Hz spectral flux onsets) give h1 an impulse that alternates direction each kick, so it pushes and then pulls.
>   - **Hats** (>5 kHz flux onsets) give h2 smaller random-direction impulses.
> - h1 magnitude follows loudness plus bass (fast attack, slow release). h2 magnitude follows high-band energy.
> - **Silence:** keep a learned noise floor and an active/quiet gate. When quiet, everything springs back to a clean, still blinds image.
>
> **Where the handles sit**
> - The handles follow movement in the frame: a 64×48 frame-difference centroid. h1 goes to the moving person, and h2 to an offset region.
> - Dragging moves h1 and shift-drag moves h2. A manual position holds for 8 s, then tracking resumes.
>
> **Controls and extras**
> - A start overlay requests camera and mic with echo cancellation, noise suppression and auto gain all off.
> - Fallbacks: a drawn test card if there's no camera, and a synthetic 122 BPM groove if there's no mic.
> - Keys: H toggles the HUD, M mirror, C switches front/back camera, F fullscreen, R records the composited canvas plus mic to MP4/WebM via MediaRecorder. Double-tap toggles the HUD on phones.
> - Render the WebGL output and the HUD into one 2D canvas so recordings include the HUD. Run at 60 fps on a phone.

---

## 2. Hand Producer: make music with hand gestures

> Build a single self-contained HTML page (vanilla JS, Canvas 2D, Web Audio, MediaPipe Tasks Vision `HandLandmarker` loaded from the jsDelivr CDN, two hands, VIDEO mode, GPU with CPU fallback). The user's hands control a live music engine, and every gesture shows as light drawn on the hands over the mirrored, darkened camera image.
>
> **Gesture map.** Assign roles by screen side: left hand = beat + mix, right hand = chords + melody.
>
> | Hand | Gesture | Music |
> |---|---|---|
> | Left | open palm | drums play (start) |
> | Left | fist | drums stop |
> | Left | 1–4 fingers up | drum layers: 1 kick · 2 + clap · 3 + offbeat hats · 4 + 16th hats and percussion |
> | Left | hand height | master volume |
> | Left | wrist tilt (angle of wrist→middle knuckle) | low-pass filter sweep: upright = open, tilt to close |
> | Left | pinch and hold | snare roll that builds; release for the drop |
> | Right | left/right position | picks one of 6 chords (A minor: Am C Dm Em F G), shown as zones in a top bar |
> | Right | open palm | sustained pad chord |
> | Right | fist | chord off |
> | Right | pinch tap (thumb + index) | strum the chord once, on your timing |
> | Right | point (index only) | arpeggiator in 16ths; hand height = octave |
> | Right | peace sign, held 0.6 s | switch minor ⇄ major (A major: A Bm C#m D E F#m) |
> | Right | hand height | brightness: pad filter and wider voicing |
> | Both | distance between hands | reverb amount |
> | Both | bring hands together fast | crash/impact |
> | Both | both fists, held 1 s | stop everything |
>
> **Recognising gestures**
> - A finger counts as extended when its tip is farther from the wrist than its PIP joint × 1.12. For the thumb, use the distance from the thumb tip to the index MCP relative to palm size (wrist→middle MCP).
> - Pinch = thumb tip–index tip distance < 0.32 × palm size.
> - Debounce: a gesture must hold for 120 ms (30 ms for pinch), and a chord zone for 120 ms.
>
> **Sound**
> - Everything is synthesised in Web Audio, with a lookahead scheduler on 16th-note steps (112 BPM; ←/→ change tempo).
> - Drums: kick = sine 150→42 Hz pitch drop. Clap = three bandpassed noise bursts. Hats = highpassed noise. Percussion = short triangle blips. Crash = long highpassed noise plus a kick.
> - Pad: 4 voices × 2 detuned saws through a low-pass, gliding between chords. Strum and arpeggio: plucked saws through a decaying filter.
> - Signal chain: bus → master low-pass → dry + convolver reverb (generated decaying-noise IR) → compressor → volume → output, with an analyser tapped for visuals.
> - Push every scheduled hit into a queue so the visuals fire exactly when the sound plays.
>
> **Visuals on the hands**
> - Camera at about 50% brightness, slightly desaturated, so the light pops.
> - Both hands: dotted bone lines, joint dots, rotating arc rings on extended fingertips, and fading dot trails behind the fingertips.
> - Left hand:
>   - a palm dial of concentric arcs that rotates with the wrist
>   - a 16-step sequencer ring around the palm showing active steps, with the current step lit amber
>   - an orange arc gauge for filter cutoff
>   - readouts: "rotation 23°", "filter 4.2k", "vol 0.64", "beat · 3 layers"
>   - the finger count floating at each extended tip
>   - sparks from the fingertips on every kick
> - Right hand:
>   - a radial rainbow spectrum aura around the palm, driven by the analyser and tinted by the current chord's hue
>   - chord tones as dots on the inner ring, placed by pitch class
>   - a dotted pinch gauge between thumb and index
>   - the chord name in large text beside the hand, with mode and brightness readouts
>   - each note emits sparks and a floating scale-degree number from the index tip
> - Between the hands: a dotted link labelled with the space (reverb) amount.
> - Top bar: transport, BPM, key, tracking status, and a stop-hold progress indicator.
>
> **Extras**
> - An intro sheet showing the full gesture map, with "start camera" and "try without camera".
> - The no-camera demo uses procedurally built 21-point hands that cycle through the gestures, so the page can be seen and tested without a webcam.
> - Keys: H hides labels, ? reopens the sheet.

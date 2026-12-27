---
name: itwalks
description: Teaches a small legged robot with servos (robot dog, quadruped, hexapod, spider, crab, lizard, biped) to walk in a MuJoCo simulation, examines it, and writes a 3D page, a video, the program for its board and a parts list. Use it when somebody wants a walking robot designed, simulated, tested or programmed, from one message or from their own MuJoCo or URDF file; wants a gait, a walking controller or an Arduino walking sketch; asks whether their legged robot will walk; or has built one that falls, sinks or shakes. Not for wheels, drones, robot arms or full-size humanoids.
license: MIT
---

# itwalks

You draw the robot. itwalks teaches it to walk, examines it in 100 worlds with weak servos, loose gears and slippery floors, and leaves what the person needs to see and build it.

**Do not write a gait search or a servo simulator of your own.** Agents spent 5 to 40 minutes on that; `walk` needs 35 seconds to 14 minutes (two legs longest), also for a `robot.xml` that you drew.

```bash
uv run scripts/itwalks.py --help          # path relative to this file; uv fetches Python and the packages
```

Without uv: Python 3.11 or newer with `mujoco numpy pillow`. Below, `itwalks.py` stands for this.

## The road

```bash
itwalks.py servo MG90S                                         # 1 s: what it really lifts, and who measured that
itwalks.py check robot.xml --servo MG90S                       # 1 s: a picture, feet, weight, legs that cut into each other
itwalks.py walk robot.xml --servo MG90S --power "4 AA NiMH"    # gait, exam, a folder with everything
```

1. **Body first.** A `robot.xml`, a URDF, or our short [robot.json](references/robot-json.md), quickest to draft.
   For a printer, one script writes parts and `robot.xml`: copy [this dog](examples/pup/parts.py). Give servos, battery and boards their real weight. In a step one foot carries up to half of the
   robot: that (kg) times its distance along the floor to the servo that lifts the leg (cm) gives kg cm. The servo should have at least 3 times as much.
2. `check`, then look at the picture.
3. `walk`, with the battery they will use.
4. Problems? **Change the body, not the gait**: feet closer, less weight, stronger servo or battery. Then `check` and `walk` again.

## A gait of their own

Only if they bring one or want one:

```bash
itwalks.py exam robot.xml controller.py --servo MG90S --power "4 AA NiMH" -o robot-exam      # 10 to 40 s: the same exam, the same page
```

It takes any `act(t, qpos, qvel)` that returns `{joint: angle}` or a list, without a wrapper. Run it on the first version that moves, not at the end. It runs that Python file: read a stranger's first.
For your own simulation: `itwalks.py servo MG90S --model`.

## Read the answer

The verdict is "WALKS", "WALKS, WITH PROBLEMS" or "DOES NOT WALK". Pass it on with every problem and everything that was not tested. Nobody has built a robot from this simulation yet: "worth a prototype", never "it will work".

## A design is finished when the person has

- [ ] the 3D page `robot.html`, **opened for them**, and the video `walk.mp4`
- [ ] print files, or for wood a drawing: [print.md](references/print.md)
- [ ] the program for their board: [sketch.md](references/sketch.md) (`--phone`: ESP32 remote; `--button PIN`)
- [ ] what to buy, with a sum. `parts.md` is a start. Always a fuse; lithium: charger, alarm
- [ ] the first three steps: test one servo, print one test piece, build one leg
- [ ] one sentence on what nobody knows yet

## Read when needed

| File | When |
|---|---|
| [walk-and-exam.md](references/walk-and-exam.md) | a problem to solve, options, their own controller, `motors` (the weakest servo that works) |
| [robot-json.md](references/robot-json.md) | before you write a `robot.json` |
| [print.md](references/print.md) | before you draw parts: our library, servo sizes, test piece, CAD skill |
| [sketch.md](references/sketch.md) | before you hand over the program |
| [limits.md](references/limits.md) | no body yet, just "will these servos carry it?": `itwalks.py limits dog --servo MG996R --weight 2` |
| [diagnose.md](references/diagnose.md) | a built robot sinks, shakes, resets or gets hot: `itwalks.py diagnose dog --servo MG996R --symptom shakes` |

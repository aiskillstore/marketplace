# `walk`, `exam`, `motors`, `race`: does it walk?

The order of work, from [SKILL.md](../SKILL.md): `check`, `walk` with the battery, change the body, again. This page is for the moment when something is in the way.

| Command | Takes | Leaves |
|---|---|---|
| `check robot.xml --servo MG90S` | 1 s | a picture, feet, weight, legs that cut into each other, the pose for the horns if it is not the drawn one; `-o` takes a folder or a FILE.png |
| `walk robot.xml --servo MG90S --power "4 AA NiMH"` | 35 seconds (`--walks 2000 --no-steer --no-video`) to 14 minutes on two threads of a busy laptop, most often two to six. Two legs take longest: more tries, and three to six minutes of steering. It says when it begins with the steering, and every half minute how far it is | a folder, `NAME-walk` or what `-o` says; a file called `robot.xml` is called as in its `model="..."`, else like its folder |
| `exam robot.xml controller.py --servo MG90S --power "4 AA NiMH" -o robot-exam` | 10 to 40 s | the verdict in the first line, a page and a video in `robot-exam` |
| `motors robot.json` | about five minutes for four legs, longer for others | the weakest servo that walks |

Do not sleep for a fixed time: run them in the foreground, or in the background and read the last line.

## Which file

- `robot.json` ([robot-json.md](robot-json.md)): the servos' weight is added for you. Terrain, `motors`, `limits` and other servos work best with it.
- `robot.xml` (MuJoCo) or a URDF, yours or somebody's. **The weight stays as in the file**: servos, battery and boards have to be in it. The standing pose is the keyframe `home` or `stand`, else the first keyframe, else all joints at 0.
  Give every joint a name and a range that the servo can turn, 180 degrees in all for hobby servos.
- **The horns go on in the middle of each joint's range**, which need not be the pose you drew: -45 to 25 degrees means -10. `check` and `walk` say so, `check` also draws that pose. Ranges that reach equally far to both sides of your pose avoid it.
- **Only a joint with a motor is a servo.** In a MuJoCo file that is a joint with an actuator; other hinges stay free, and those tied by `<equality><joint joint1="pin" joint2="hip" polycoef="0 1 0 0 0"/>` follow, as the rods of a parallel leg do.
  In a file without any motor, as every URDF, each hinge gets a servo, except those with `<mimic>`.
- Without `--servo` the file's own torque limits count, and a file that has none is refused. A URDF brings effort and velocity; a MuJoCo file mostly has no speed, then 20 rad/s is assumed.
- Read the notes that it prints, they are also in the report. Feet without grip, or motors that pull harder one way than the other, are listed as problems.

## Servo and battery

- `--servo "20 kg cm, 11.1 rad/s, 68 g, 12 V"`: a servo that is not in the table, with its own numbers. Do not take a similar name instead: its strength and speed can be far from yours.
  For a servo that is in the table use its name alone: shops are often too kind, and with their number a robot can pass that falls with ours. If you type a number anyway, the answer names both.
- `--servo-test "300 g at 4 cm"` for `walk`: what the person's own servo lifted. It replaces the strength in our table. Ask for it before they buy the full set, cheap copies can have half of it.
- `walk robot.xml --servos servos.json`, also for `check` and `exam`: one servo per joint, with a gear if there is one: `{"FL_hip": "MG996R", "*_knee": {"name": "MG996R", "ratio": 2}}`. In a `robot.json` each link can have its own `servo`.
- `--power "2S LiPo 2200 mAh 25C, 6 V 10 A BEC"`: what feeds the servos and what sits between, in the person's words. The amps of the walk pull the volts down, and the servos get weaker and slower with them. Without it the servos get full volts, and the
  answer says so. Always give it: of 16 robots in our test two failed at a second judge. With full volts one of them still walked in 97 of 100 worlds here, with its own battery in 88.
  A battery that it cannot read stops it; that is no all-clear.

## What `walk` writes

Into `NAME-walk`, or the folder after `-o`. It refuses a folder with a `robot.xml` or `controller.py` of your own.

- `robot.html`: the walk in 3D, one file, works offline. Open it for the person. `walk.mp4`, or `walk.gif` without `ffmpeg`: the video.
- `arduino/NAME/NAME.ino`: the walk for the board, with setup and remote control, see [sketch.md](sketch.md). If there is none, the output says why.
- `controller.py`: the same in Python with numpy, `act(t, qpos, qvel, forward=1, side=0, turn=0)`. It passes `exam` as it is. It is meant for a Raspberry Pi too; nobody has tried that yet.
- `parts.md`: shopping list without prices, with the battery that you named (for a body of your own only then, else just what the program needs), a ten-minute test for one servo, which servo goes on which place, wiring in words, what to check before the first step.
- `report.md`: the exam, what to fix, steering, power (amps and minutes with the battery that you named; without one: regulator and lithium packs), weights, and how much more it can carry.
- `robot.xml`: the MuJoCo model with these servos. `gait.json`, `result.json`: all the numbers; `result.json` has `steering`, `power`, `weights` and `spare_kg`.

A gait that walks is then taught to go back, turn and step sideways, and tested with random commands. `Steers` says what it learned, and what not.

## What the verdict means

Every gait takes the same exam. Limits and reasons: `validation/EXAM.md` in the repository.

- **DOES NOT WALK**: it falls in the ideal world; or falls by itself in more than half of 100 worlds with all faults at once (friction, weights, weak and soft servos, delay, loose gears, noise, a small nudge); or hardly moves;
  or cannot hold its own standing pose; or a servo averages more than 50% of its stall torque; or walks in fewer than 50 of the 100 worlds;
  or the battery named with `--power` burns the servos, gives up, or leaves them less than half of their strength. If body or battery alone decide it, `walk` says so in seconds and does not search.
- **WALKS, WITH PROBLEMS**: it walks, but at least one thing is wrong. For example: fewer than 90 of the 100 worlds, falls when it stops, starts or turns, fails on 6 mm bumps, a servo above 36%, cannot get up, stands only with
  fresh servos, creeps, no weight left for the battery, parts that go through each other.
- **WALKS**: none of that.

These never change the verdict, but tell the person about them:

- **With cheap copies**: 40 worlds with servos that give 45 to 60% of the strength it counts with, and "works down to". If few worlds pass: test one servo before buying the set, or take a stronger one.
- **Can carry**: the extra weight that still passed.
- **Not tested**: what the controller cannot be asked, for example to turn. That is not a pass.

**Gets up** starts from lying on its trunk. If it fails, somebody has to lift the robot into its pose, also after every fall. Robots with fewer than four feet are not tested: somebody has to set them up.

## What to change after a no

One thing at a time, then `check` and `walk` again:

| It says | Change the body |
|---|---|
| a servo too hot, sinks, cannot get up | feet closer to the servos that lift them (along the floor), shorter or straighter legs, less weight; then the next servo |
| falls in many worlds, also without the nudge | battery first (run it once without `--power`: if it walks then, the supply is too weak), then wider feet, lower trunk |
| falls on bumps, drags feet | round feet, a longer lower leg, more room between trunk and floor |
| creeps | longer legs or more travel in the joint that swings the foot forward |
| legs cut into each other | move the hips apart: no gait repairs a wrong drawing |
| WALKS, but fragile | `--walks 40000`, or `--seed 1` for another try |

A gait that is not sturdy gets up to two more tries by itself, the last one twice as long, so a bad body takes about four times as long as a good one: let it finish (`--once` turns this off).

## How to tell it

- The verdict in the tool's own words, with the metres in ten seconds beside it. Do not turn a problem into a footnote.
- DOES NOT WALK can also mean "it goes 4 m in 10 s and cooks its servos": then say that, and which rule it breaks.
- Name the hottest servo and its load. Above a third nobody promises that it lasts.
- Currents, minutes and battery weights are estimates from stall currents. Pass on the whole range. If the report says that the battery does not fit into the trunk's weight, that is a real problem: put the true weight in and `walk` again.
- Loose gears, delay, weak motors and weak copies are tested; parts that bend and cables that drag are not.

## Their own controller: `exam`

The file has `act(t, qpos, qvel)`, called 50 times a second. It returns joint angles in radians: a dict `{joint: angle}`, or a list in the order of the motors in the file. It may keep its own clock and its own stop.

- Extra arguments, if it has them, are used: `forward=1` (0 must mean stand still), `turn=0`, `side=0`. Without `forward` or `turn` the exam says that stopping or turning was not tested.
- `controller.py` and `gait.json` of this tool work too.
- **The page again without learning again**, after a change of colours or meshes: `exam robot.xml robot-walk/gait.json --servo MG90S --power "4 AA NiMH" -o robot-page`. With `gait.json` the page keeps "Drive it" and the steering. Joints and standing pose must be the same;
  if `walk` said that it bends the legs or stands with its feet closer, change its own `robot.xml` in the folder instead.
- The robot walks towards +x. Floor, gravity, friction and motors of the file are replaced; it lists what it replaced: pass that on. `--keep-servo` believes the torques in the file instead.
- It hides what a real robot cannot know: place, height and speed over the floor. Tilt and turning rates come with noise.
- `--json` prints all numbers: use it instead of cutting the text apart. `-o result.json` saves them, `-o FOLDER` leaves page and video. Exit code: 0 WALKS, 1 the other two, 2 bad input.
- `own_file` in the answer has the two numbers that put the same servo into their own MuJoCo file. `servo MG90S --model` has all of them with their sources: use these if you must write a simulation.

**Run it early**: on the first version that moves. One agent ran it in minute 38 of 42, and what it found could no longer change the robot.

To tune such a gait change numbers before code, one at a time: a slower step rate first (a servo has less torque the faster it turns), then shorter and lower steps, then straighter legs and less weight, stiffness last. Keep their code.
Give the numbers to change, the distance before and after, and how many settings you tried: that none of those passed does not mean that none can.

## Options

- `--terrain slope:10`, `stairs:0.02`, `rough:0.015` (degrees or meters)
- `--walks 2000 --no-steer --no-video`: a quick round while the body still changes, 40 s with 8 servos on two threads. The gait is slower, the exam is the same. The last run without these three.
- `--walks 40000`: a longer search. `--seed 1`: another try. The same seed gives the same gait. `--start folder/gait.json`: continue from an earlier gait after a small change; that gait stays if the search finds none that does better in 100 new worlds.
- `--max-load 1`: speed above all. The default 0.33 keeps servos cool and costs more than half the speed (our dog, one run each: 0.17 m/s, not 0.65). Only for somebody who wants the fastest walk in simulation: expect DOES NOT WALK, because
  the servos cook, and a robot with that verdict learns no steering. With 0.45 the dog got WALKS, WITH PROBLEMS at 0.26 m/s.
- `--board pins` or `--board pca9685`: how the servos are plugged in, see [sketch.md](sketch.md).
- `--imu` / `--no-imu`: whether the gait may use a motion sensor. Default: only robots with fewer than four feet.
- `--no-steer`: skip the steering. `--no-video`: no video. `--threads 2`: how many threads.

## `motors` and `race`

`motors robot.json` tries at most eight servos that people really use and that can hold the robot, and names the weakest one that WALKS in two exams. `--servos "SG90,MG90S,MG996R"` tries others, `--servos all` all of the table
(half an hour and more). That is not always the lightest or smallest: it prints weight and size, and what is wrong with the servos that almost pass. Put the chosen servo into `robot.json` and `walk` again before you hand over the sketch.

`race folder1 folder2` puts several walks side by side in one page: designs, or terrains, each walked into its own folder with `-o`.

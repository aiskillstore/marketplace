# `robot.json`: draw a robot

Read this before you write or change a `robot.json`. Start from the closest file in `robots/`: crab, dog, dog8, biped, spider, spider12, spider8, hexapod, hexapod12, lizard. Then change its sizes.
Afterwards run `check robot.json` and look at the picture it writes.

Meters, kilograms, degrees. Everything is in the robot's own frame **in its standing pose**: x forward, y left, z up.
No part has a rotated frame. Joint angle 0 is the pose you draw.

```json
{
  "name": "dog", "about": "small four-legged dog", "servo": "MG996R", "color": "#f2b134", "travel": "forward",
  "body": [
    {"shape": "box", "size": [0.22, 0.09, 0.06], "mass": 0.45},
    {"shape": "sphere", "at": [0.14, 0, 0.05], "radius": 0.035, "mass": 0.05}
  ],
  "limbs": [
    {"name": "fore", "mirror": true, "at": [0.09, 0.06, 0], "links": [
      {"axis": "roll",  "to": [0, 0.03, 0], "range": [-30, 30]},
      {"axis": "pitch", "to": [-0.05, 0, -0.075]},
      {"axis": "pitch", "to": [0.045, 0, -0.085], "foot": {"shape": "sphere", "radius": 0.013}}]},
    {"name": "hind", "mirror": true, "at": [-0.09, 0.06, 0], "links": ["... the same three links ..."]}
  ]
}
```

## Keys

- `body`: shapes that make up the trunk. `box` and `ellipsoid` take `size` (full lengths), `sphere` takes `radius`, `cylinder` and `capsule` take `radius` + `length`, or `from` + `to`. `at` places, `rotate` turns,
  `"ghost": true` is decoration (eyes, ears). **Include the battery and electronics in `mass`**; without `mass`, parts weigh as 3D prints.
- `limbs`: chains of links. `at` is where the limb meets the body. `"mirror": true` adds the twin on the other side (y becomes -y).
- each link: a servo turns about `axis` at the start of the link, and the link runs to `to`, an offset from its start. `axis`: `roll` turns about x, `pitch` about y, `yaw` about z, or give `[x, y, z]`.
  Without `to` it is a second servo at the same spot. Also `range` (degrees, must contain 0; without it -60 to 60), `radius`, `servo`, `foot` or `extra` shapes, `color`, `mass`.
- `"on": "spine1"` attaches a limb to an earlier link (limb name + link number, counted from 0) instead of the body: tails, bending spines.
- `travel`: `forward`, `left`, `right`, `backward`. A crab goes `left`.
- `servo`: a name from the table, such as SG90, MG90S, MG996R, DS3218, STS3215 or XL330 (some 70 in all: look it up with `itwalks.py servo MG90S`), or `{"torque": N*m, "speed": rad/s, "mass": kg}`
  (add `"bus": "feetech"` or `"dynamixel"` for a serial-bus servo). Its weight is added for you at each joint. For a few bus servos there is no sketch, `servo` says so.
- `servo_test`: what the person's own servo lifted, like `"300 g at 4 cm"`. It replaces our torque for `servo`.
- An unknown key is an error, so that a misspelled `mass` cannot pass unnoticed. For remarks use `name` or `about`, on any part.
- PWM servos turn 90 degrees each way at most: keep `range` inside that.
- Parts that overlap as drawn do not touch in the simulation. That is fine at a joint. A guard drawn through a leg is not: the exam reports parts that sink more than 3 mm deeper.

## What makes a body walk

- Feet outside the trunk's outline, low trunk, thighs and shins of similar length with bent knees.
- Per leg one joint that swings the foot along the travel direction and one that lifts it. A leg pointing sideways (spider, crab, hexapod) swings with `yaw` and lifts with `roll`; a leg pointing down (dog) swings and
  lifts with two `pitch` joints.
- **The easiest two-legged robot has 4 servos**, the Otto kind: per leg a hip that turns (`yaw`) and right under it an ankle that tilts a large flat foot (`roll`). It sways from foot to foot and turns the hips. The
  [dinosaur](https://github.com/abdumutalipabay0/itwalks/tree/main/gallery/dino) is built like that: 4 MG90S, 100 of 100 worlds, 5 cm a second, in simulation, but WALKS, WITH PROBLEMS: flat floors only. Under a plain box of
  62 x 66 x 75 mm and 170 g the same legs did 4 cm a second, also 100 of 100. One leg, the other comes from `mirror`:

  ```json
  {"name": "leg", "mirror": true, "at": [0, 0.019, 0], "links": [
    {"axis": "yaw", "to": [0, 0, -0.030], "range": [-40, 40], "radius": 0.009},
    {"axis": "roll", "range": [-40, 40], "foot": {"shape": "box", "at": [0.003, 0.005, -0.0155], "size": [0.064, 0.036, 0.003]}}]}
  ```

  The dinosaur has no motion sensor: give `walk` the option `--no-imu`. Without it `walk` counts on one for two legs, and the sketch does not start without it.
- Four servos can also drive four legs, one each. A frog like that got WALKS: 0.66 m in 10 s, 100 of 100 worlds. But it turns only 5 degrees a second and cannot step sideways.
- A two-legged robot with knees needs flat box feet, hip `roll`, and ankles with `pitch` and `roll`: 10 servos, see `robots/biped.json`.

## After `check`

Open the PNG. Is it the animal that was asked for? Do the feet reach the floor, do left and right match? Fix the drawing now: no search can repair a wrong body.
`check` also prints where the weight is: servos, legs, trunk. The trunk's figure has to cover frame, battery and electronics; ask yourself whether it can.
Then `walk robot.json --power "4 AA NiMH"`, with the battery they will use. If it finds problems, change the drawing, not the gait.

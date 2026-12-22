# Minifigure Geometry, ABS Materials, and Brickfilm World Anchors / 积木人仔几何、高光ABS材质与凸粒场景锚点

AI video models frequently blur **LEGO minifigures** into **Roblox R6 boxes** or **humanized cartoon dolls**. An authentic LEGO-style brickfilm locks four unmistakable physical details at once:

1. **Tapered Trapezoidal Torso** (narrower shoulders flaring cleanly to the waist — never a vertical rectangular `2×2×1` Roblox box).
2. **Cylindrical Head + Unbranded Open Hollow Top Stud** (or snug molded ABS hairpiece/helmet/hard hat).
3. **Angled Curved Arms + Glossy C-Shaped Claw Hands** (built to clip `3.18mm` cylindrical handles — never human five fingers and never flat Roblox block stumps).
4. **T-Shaped Hip Divider + Hinged Dual Legs + Front Toe Steps** standing on **3D Raised Circular Studded Baseplates**.

## 1. Canonical Minifigure Proportions (`classic-minifig` · ~40.5 mm / 4.2 bricks tall)

| Part | Real Scale | Visual Silhouette Rule | Common Drift to Block |
| --- | --- | --- | --- |
| **Hollow Top Stud** | `4.8 mm` dia × `1.8 mm` high | Unbranded smooth flat circular rim with recessed hollow center | Embossed `LEGO` logo text, Roblox studless smooth top |
| **Cylindrical Head** | `10.2 mm` dia × `8.5 mm` high | Crisp cylinder with tight top/bottom chamfers + flat 2D pad-printed face | 3D nose, realistic lips, Minecraft cube, chunky barrel |
| **Trapezoidal Torso** | `12.4 mm` top → `15.4 mm` waist | Clean trapezoid slope, crisp ABS bevels, pad-printed chest emblem | Flat-sided vertical `2×2×1` Roblox box torso |
| **Arms & C-Claws** | Curved tapered sleeves + C-hooks | Slight elbow cant, cylindrical yellow wrist peg, glossy open C-claw | Five human fingers, Roblox `1×2×1` flat rectangular hands |
| **T-Hip & Dual Legs** | `15.4 mm` total width, `17.5 mm` high | Horizontal hip belt bar + central crotch tab + front foot toe step | Flush thighless Roblox legs with zero hip divider |
| **Baseplate Studs** | `8.0 mm` pitch, `4.8 mm` stud dia | Repeating 3D raised circular studs + staggered brick wall seams | Smooth studless Roblox `SmoothPlastic` baseplate |

## 2. Four Glossy ABS Brickfilm Shaders

| Shader ID | Best For | Key Prompt Tokens |
| --- | --- | --- |
| `glossy-abs` | Classic bright City / Space / Castle skits | `high-gloss injection-molded ABS plastic, crisp specular rim highlights on circular baseplate studs, unbranded stud tops` |
| `stopmotion-studio` | Cozy tabletop comedy & daily life | `tabletop brickfilm stop-motion photography, 50mm f/2.8 macro tilt-shift depth of field, warm studio key light, subtle brick layer seams` |
| `trans-neon-brick` | Space craters, lava bridges, night chases | `glossy dark ABS bricks paired with glowing translucent polycarbonate Trans-Light-Blue and Trans-Orange 1x1 studs and cones` |
| `vintage-matte` | Nostalgic 1980s classic sets | `1980s satin-gloss ABS interlocking bricks on classic green studded baseplate, warm tungsten tabletop bounce` |

## 3. Brick-Built FX Rule (Zero Realistic CGI Smoke or Fire)

Never prompt photorealistic flames, mist, or water splashes inside a brickfilm:
- **Fire & Lava**: stacked translucent `Trans-Orange` and `Trans-Yellow` 1×1 round plates and flame cones.
- **Water & Tears**: `Trans-Light-Blue` 1×1 round studs or crisp 2D pad-printed tear bands.
- **Smoke & Clouds**: white stepped round bricks and curved slopes.

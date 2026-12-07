"""Low-key charcoal stage with two short, hard rim lights and a restrained fill."""

DEFAULTS = {'engine': 'CYCLES', 'transparent': False, 'view_transform': 'AgX', 'look': 'None'}


def setup(studio):
    studio.world((0.34, 0.39, 0.5), 0.07)
    studio.light('Cool hard rim', (-3, 2, 2.4), 490, (0.65, 0.82, 1.0), size=(0.16, 2.7))
    studio.light('Warm hard rim', (3, 2.6, 3), 530, (1.0, 0.74, 0.51), size=(0.2, 3.2))
    studio.light('Quiet frontal fill', (-1, -5, 4), 120, size=3.5)
    studio.ground(studio.surface('Obsidian | Charcoal', (0.012, 0.015, 0.02), 0.71), sweep=True)
    studio.surface('Obsidian | Anodized aluminum', (0.045, 0.055, 0.068), 0.34, metal=0.86, texture=0.11)
    studio.surface('Obsidian | Frosted glass', (0.81, 0.87, 0.91), 0.35, transmission=0.96)
    studio.surface('Obsidian | Brushed metal', (0.32, 0.34, 0.36), 0.38, metal=0.92, texture=0.13, anisotropy=0.58)

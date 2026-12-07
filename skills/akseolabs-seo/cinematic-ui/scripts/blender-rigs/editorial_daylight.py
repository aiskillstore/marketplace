"""Raking warm daylight, a broad cool bounce and a mineral/paper set."""

DEFAULTS = {'engine': 'CYCLES', 'transparent': False, 'view_transform': 'AgX', 'look': 'None'}


def setup(studio):
    studio.world((0.62, 0.74, 0.91), 0.26)
    studio.light('Raking window sun', (-8, -4, 5), 2.3, (1.0, 0.85, 0.67), size=11, sun=True)
    studio.light('Window bounce', (2, -1, 7), 350, (0.78, 0.89, 1.0), size=(8, 5))
    studio.ground(studio.surface('Daylight | Warm limestone', (0.49, 0.44, 0.38), 0.81, texture=0.24))
    studio.surface('Daylight | Uncoated paper', (0.72, 0.66, 0.55), 0.86, texture=0.13)

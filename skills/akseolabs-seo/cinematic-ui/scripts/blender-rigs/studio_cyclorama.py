"""Neutral industrial product bay with a seamless sweep and three softboxes."""

DEFAULTS = {'engine': 'CYCLES', 'transparent': False, 'view_transform': 'Khronos PBR Neutral', 'look': 'None'}


def setup(studio):
    studio.world((0.74, 0.78, 0.83), 0.16)
    studio.light('Softbox key', (-4, -4, 6), 950, (1.0, 0.94, 0.88), size=(5, 4))
    studio.light('Softbox fill', (4, -2, 3), 340, (0.86, 0.93, 1.0), size=(3, 5))
    studio.light('Softbox separation', (1, 4, 5), 650, size=(4, 2))
    studio.ground(studio.surface('Studio | Neutral sweep', (0.48, 0.49, 0.51), 0.78), sweep=True)
    studio.surface('Studio | Satin alloy', (0.35, 0.39, 0.43), 0.35, metal=0.8, texture=0.15, bevel=0.015)
    studio.surface('Studio | Matte ceramic', (0.61, 0.60, 0.56), 0.52, texture=0.1, bevel=0.012)

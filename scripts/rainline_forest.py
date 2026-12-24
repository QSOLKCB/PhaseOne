"""QSOL-IMC · Apache-2.0. Wind-pruned alpine spruce, in millimetres."""
from math import sin, cos, tau


def spruce():
    faces = []

    def point(a, r, y):
        return [round(cos(a)*r), round(y), round(sin(a)*r)]

    for i in range(7):
        a, b = i*tau/7, (i+1)*tau/7
        p, q = point(a, 245, -650), point(b, 245, -650)
        r, s = point(a, 68, 6780), point(b, 68, 6780)
        faces.extend([['bark_dark', p, r, q], ['bark', q, r, s]])
    for layer in range(9):
        y = 1770 + layer*736
        radius = 2180 - 192*layer
        for branch in range(8):
            a = branch*tau/8 + layer*2.4
            reach = radius*(.92 + .16*sin(17*branch + 9*layer))
            tip = point(a, reach, y-410+190*sin(a*37))
            left = point(a-.53, reach*.66, y)
            right = point(a+.53, reach*.66, y)
            spine = point(a, reach*.66, y+244)
            root = [0, y+1210, 0]
            shade = 'fir_mid' if layer < 6 else 'fir_tip'
            faces.extend([['fir_deep', root, spine, left], [shade, root, right, spine],
                          [shade, spine, tip, left], ['fir_deep', spine, right, tip]])
    return faces

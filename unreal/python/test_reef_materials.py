import unittest

import numpy as np

from reef_materials import material, render, sensor


class SurfaceTests(unittest.TestCase):
    def test_attached_to_surface(self):
        p = np.random.default_rng(2).normal(size=(200, 3))*13
        for k in range(10):
            rgb, texture = material(p, k, 12)
            np.testing.assert_allclose(texture[::-1], material(p[::-1], k, 12)[1])
            self.assertGreater(texture.std(), .05)
            self.assertTrue(np.all(rgb > 0))

    def test_g8(self):
        rgb = np.array([[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]])
        np.testing.assert_array_equal(sensor(rgb, 1.), [0, 153, 102, 255])
        self.assertEqual(sensor(rgb, 1.3)[-1], 255)

    def test_matched_views(self):
        rgb = np.full((1, 16, 16, 3), 120, np.uint8)
        m = np.zeros((1, 16, 16), bool)
        m[:, 3:13, 3:13] = True
        d = dict(masks=np.packbits(m, axis=-1), rgb=rgb, gray=sensor(rgb, 1.1),
                 meta=np.array([[0, 0, 0, 0, 0, 0, 110, 100]]),
                 xyz=np.random.default_rng(1).uniform(-12, 12, (100, 3)))
        views = list(render(d, 1, 12))
        self.assertEqual(len(views), 4)
        np.testing.assert_array_equal(views[0][1], d["gray"])
        for color, gray, mask in views:
            np.testing.assert_array_equal(gray[~m], d["gray"][~m])
            np.testing.assert_array_equal(color[~m], rgb[~m])
            np.testing.assert_array_equal(mask, m)
        self.assertEqual(len(np.unique(views[1][1][m])), 1)
        self.assertGreater(len(np.unique(views[2][1][m])), 10)
        self.assertFalse(np.array_equal(views[2][1], views[3][1]))

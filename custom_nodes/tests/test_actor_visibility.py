import copy
import unittest
from test_camera import camera

class ActorVisibilityTests(unittest.TestCase):
    def test_defaults_and_round_trip(self):
        for hidden in [[], [1], [1, 3], [3, 1]]:
            settings = copy.deepcopy(camera.DEFAULT_SETTINGS) | {'hidden_actors': hidden}
            clean = camera.camera_settings(settings, [1, 3], 1, 'world', 2)
            self.assertEqual(clean['hidden_actors'], sorted(hidden))
        self.assertEqual(camera.camera_settings(copy.deepcopy(camera.DEFAULT_SETTINGS), [1, 3], 1, 'world', 2)['hidden_actors'], [])

    def test_rejects_unavailable_or_invalid_actors(self):
        for hidden in [None, True, '1', [True], [1.0], [2], [1, 3, 1], {'1': False}]:
            with self.subTest(hidden=hidden), self.assertRaisesRegex(ValueError, 'Hidden actors'):
                camera.camera_settings(copy.deepcopy(camera.DEFAULT_SETTINGS) | {'hidden_actors': hidden}, [1, 3], 1, 'world', 2)
